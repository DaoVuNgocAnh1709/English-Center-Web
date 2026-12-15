import { createHash, randomInt, randomUUID } from "node:crypto";
import {
  BadRequestException,
  ConflictException,
  HttpException,
  HttpStatus,
  Injectable,
  Logger,
  Optional,
  UnauthorizedException,
} from "@nestjs/common";
import { JwtService } from "@nestjs/jwt";
import { Role } from "@prisma/client";
import * as argon2 from "argon2";
import * as nodemailer from "nodemailer";
import { PrismaService } from "../prisma/prisma.service";
import { RealtimeService } from "../realtime/realtime.service";
import { RedisService } from "../redis/redis.service";
import { AccessPayload, RefreshPayload } from "./auth.types";
import { ChangePasswordDto } from "./dto/change-password.dto";
import { ForgotPasswordDto } from "./dto/forgot-password.dto";
import { LoginDto } from "./dto/login.dto";
import { RegisterDto } from "./dto/register.dto";
import { ResetPasswordDto } from "./dto/reset-password.dto";

const MAX_FAILED_LOGIN_ATTEMPTS = 5;
const LOCKOUT_DURATION_MS = 5 * 60 * 1000;
const RESET_CODE_TTL_MS = 15 * 60 * 1000;
const RESET_COOLDOWN_MS = 60 * 1000;

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);
  private readonly failedAttempts = new Map<
    string,
    { count: number; lockedUntilMs: number }
  >();
  private readonly resetCooldowns = new Map<string, number>();
  private readonly resetFailedAttempts = new Map<
    string,
    { count: number; lockedUntilMs: number }
  >();

  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
    private readonly realtime: RealtimeService,
    @Optional() private readonly redis?: RedisService,
  ) {}

  private hashToken(token: string) {
    return createHash("sha256").update(token).digest("hex");
  }

  private async assertNotLocked(
    map: Map<string, { count: number; lockedUntilMs: number }>,
    redisPrefix: string,
    email: string,
    messagePrefix: string,
  ) {
    if (this.redis?.isReady()) {
      const key = `${redisPrefix}:${email}`;
      const count = await this.redis.getNumber(key);
      if (count !== null && count >= MAX_FAILED_LOGIN_ATTEMPTS) {
        const ttlSec = await this.redis.getTtlSeconds(key);
        const remainingMinutes = Math.max(1, Math.ceil(Math.max(1, ttlSec) / 60));
        throw new HttpException(
          `${messagePrefix} Vui lòng thử lại sau ${remainingMinutes} phút.`,
          HttpStatus.TOO_MANY_REQUESTS,
        );
      }
    }
    const entry = map.get(email);
    if (!entry) return;
    if (entry.lockedUntilMs > Date.now()) {
      const remainingMinutes = Math.max(
        1,
        Math.ceil((entry.lockedUntilMs - Date.now()) / 60_000),
      );
      throw new HttpException(
        `${messagePrefix} Vui lòng thử lại sau ${remainingMinutes} phút.`,
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
    if (entry.lockedUntilMs > 0 && entry.lockedUntilMs <= Date.now()) {
      map.delete(email);
    }
  }

  private async recordFailedAttempt(
    map: Map<string, { count: number; lockedUntilMs: number }>,
    redisPrefix: string,
    email: string,
  ) {
    if (this.redis?.isReady()) {
      await this.redis.incrementWithTtl(
        `${redisPrefix}:${email}`,
        Math.ceil(LOCKOUT_DURATION_MS / 1000),
      );
    }
    if (map.size > 10_000) {
      map.clear();
    }
    const prev = map.get(email) || { count: 0, lockedUntilMs: 0 };
    const nextCount = prev.count + 1;
    const lockedUntilMs =
      nextCount >= MAX_FAILED_LOGIN_ATTEMPTS
        ? Date.now() + LOCKOUT_DURATION_MS
        : 0;
    map.set(email, { count: nextCount, lockedUntilMs });
  }

  private async clearFailedAttempts(
    map: Map<string, { count: number; lockedUntilMs: number }>,
    redisPrefix: string,
    email: string,
  ) {
    map.delete(email);
    if (this.redis?.isReady()) {
      await this.redis.del(`${redisPrefix}:${email}`);
    }
  }

  private async deliverResetEmail(
    email: string,
    fullName: string,
    code: string,
  ): Promise<boolean> {
    const from =
      process.env.SMTP_FROM ||
      process.env.MAIL_FROM ||
      "HECFlash <no-reply@officestaging.id.vn>";
    const subject = `[HECFlash] Mã xác nhận đặt lại mật khẩu: ${code}`;
    const text = `Xin chào ${fullName},\n\nMã xác nhận đặt lại mật khẩu HECFlash của bạn là: ${code}\nMã có hiệu lực trong 15 phút. Nếu bạn không yêu cầu đổi mật khẩu, hãy bỏ qua email này.\n\nTrân trọng,\nHECFlash Study Hub`;
    const html = `<div style="font-family:Arial,sans-serif;max-width:480px;margin:0 auto;padding:24px;background:#f7f5ef;border-radius:16px"><div style="background:#ffffff;padding:24px;border-radius:14px;border:1px solid #e6e1d6"><h2 style="margin:0 0 12px;color:#76111e">HECFlash.</h2><p style="margin:0 0 12px;color:#1c1e21;font-size:14px">Xin chào <strong>${fullName}</strong>,</p><p style="margin:0 0 16px;color:#5f656e;font-size:14px;line-height:1.6">Mã xác nhận 6 chữ số để đặt lại mật khẩu của bạn là:</p><div style="background:#fdf0f1;color:#d91f2a;font-size:30px;font-weight:900;letter-spacing:8px;text-align:center;padding:16px;border-radius:12px">${code}</div><p style="margin:16px 0 0;color:#5f656e;font-size:12px;line-height:1.5">Mã có hiệu lực trong <strong>15 phút</strong>. Nếu bạn không thực hiện yêu cầu này, hãy bỏ qua email này.</p></div></div>`;

    if (process.env.RESEND_API_KEY) {
      const res = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ from, to: [email], subject, text, html }),
      });
      if (!res.ok) {
        this.logger.warn(`Resend email delivery failed (${res.status}) for ${email}`);
        return false;
      }
      return true;
    }

    if (process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS) {
      try {
        const port = Number(process.env.SMTP_PORT || 587);
        const transporter = nodemailer.createTransport({
          host: process.env.SMTP_HOST,
          port,
          secure: port === 465,
          auth: {
            user: process.env.SMTP_USER,
            pass: process.env.SMTP_PASS,
          },
        });
        await transporter.sendMail({ from, to: email, subject, text, html });
        return true;
      } catch (err) {
        this.logger.warn(
          `SMTP delivery failed for ${email}: ${err instanceof Error ? err.message : String(err)}`,
        );
        return false;
      }
    }

    this.logger.log(`[DEV PASSWORD RESET] Email=${email} Code=${code} (TTL 15m)`);
    return false;
  }

  async register(dto: RegisterDto) {
    const email = dto.email.trim().toLowerCase();
    const existing = await this.prisma.user.findUnique({ where: { email }, select: { id: true } });
    if (existing) {
      throw new ConflictException("Email này đã tồn tại trong hệ thống.");
    }
    const passwordHash = await argon2.hash(dto.password);
    const user = await this.prisma.user.create({
      data: {
        email,
        fullName: dto.fullName.trim(),
        passwordHash,
        role: Role.STUDENT,
        isActive: true,
      },
    });
    return this.createSession(user.id, user.email, user.role);
  }

  async login(dto: LoginDto) {
    const email = dto.email.trim().toLowerCase();
    await this.assertNotLocked(
      this.failedAttempts,
      "auth:login-fail",
      email,
      `Bạn đã nhập sai mật khẩu quá ${MAX_FAILED_LOGIN_ATTEMPTS} lần.`,
    );
    const user = await this.prisma.user.findUnique({ where: { email } });
    if (!user || !user.isActive || !(await argon2.verify(user.passwordHash, dto.password))) {
      await this.recordFailedAttempt(this.failedAttempts, "auth:login-fail", email);
      throw new UnauthorizedException("Email hoặc mật khẩu không đúng.");
    }
    await this.clearFailedAttempts(this.failedAttempts, "auth:login-fail", email);
    // Single-session enforcement: revoke all previous active sessions for this user
    await this.prisma.refreshSession.updateMany({
      where: { userId: user.id, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    const tokens = await this.createSession(user.id, user.email, user.role);
    // Notify any previously connected devices immediately via SSE and clear session cache
    this.realtime.emitSessionRevoked(user.id, tokens.sessionId);
    return tokens;
  }

  async forgotPassword(dto: ForgotPasswordDto) {
    const email = dto.email.trim().toLowerCase();
    const now = Date.now();
    if (this.redis?.isReady()) {
      const ttl = await this.redis.getTtlSeconds(`auth:reset-cd:${email}`);
      if (ttl > 0) {
        throw new HttpException(
          `Vui lòng đợi ${ttl} giây trước khi yêu cầu gửi lại mã.`,
          HttpStatus.TOO_MANY_REQUESTS,
        );
      }
    }
    const lastSent = this.resetCooldowns.get(email) || 0;
    if (now - lastSent < RESET_COOLDOWN_MS) {
      const waitSec = Math.max(1, Math.ceil((RESET_COOLDOWN_MS - (now - lastSent)) / 1000));
      throw new HttpException(
        `Vui lòng đợi ${waitSec} giây trước khi yêu cầu gửi lại mã.`,
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    const neutralResponse = {
      message:
        "Nếu email tồn tại trong hệ thống, mã xác nhận 6 chữ số đã được gửi tới hộp thư của bạn.",
      expiresInMinutes: 15,
    };

    const user = await this.prisma.user.findUnique({
      where: { email },
      select: { id: true, email: true, fullName: true, isActive: true },
    });
    if (!user || !user.isActive) {
      return neutralResponse;
    }

    if (this.resetCooldowns.size > 10_000) this.resetCooldowns.clear();
    this.resetCooldowns.set(email, now);
    if (this.redis?.isReady()) {
      await this.redis.setExString(
        `auth:reset-cd:${email}`,
        "1",
        Math.ceil(RESET_COOLDOWN_MS / 1000),
      );
    }

    const code = String(randomInt(100_000, 1_000_000));
    const codeHash = this.hashToken(code);
    const expiresAt = new Date(now + RESET_CODE_TTL_MS);

    await this.prisma.passwordResetToken.updateMany({
      where: { userId: user.id, usedAt: null },
      data: { usedAt: new Date() },
    });
    await this.prisma.passwordResetToken.create({
      data: { userId: user.id, codeHash, expiresAt },
    });

    const delivered = await this.deliverResetEmail(user.email, user.fullName, code);
    const isProd = process.env.NODE_ENV === "production";

    return {
      ...neutralResponse,
      delivered,
      ...(!isProd && !delivered ? { devCode: code } : {}),
    };
  }

  async resetPassword(dto: ResetPasswordDto) {
    const email = dto.email.trim().toLowerCase();
    await this.assertNotLocked(
      this.resetFailedAttempts,
      "auth:reset-fail",
      email,
      `Bạn đã nhập sai mã xác nhận quá ${MAX_FAILED_LOGIN_ATTEMPTS} lần.`,
    );

    const user = await this.prisma.user.findUnique({ where: { email } });
    if (!user || !user.isActive) {
      await this.recordFailedAttempt(this.resetFailedAttempts, "auth:reset-fail", email);
      throw new BadRequestException("Mã xác nhận không đúng hoặc đã hết hạn.");
    }

    const codeHash = this.hashToken(dto.code.trim());
    const token = await this.prisma.passwordResetToken.findFirst({
      where: {
        userId: user.id,
        codeHash,
        usedAt: null,
        expiresAt: { gt: new Date() },
      },
      orderBy: { createdAt: "desc" },
    });

    if (!token) {
      await this.recordFailedAttempt(this.resetFailedAttempts, "auth:reset-fail", email);
      throw new BadRequestException("Mã xác nhận không đúng hoặc đã hết hạn.");
    }

    await this.clearFailedAttempts(this.resetFailedAttempts, "auth:reset-fail", email);
    await this.clearFailedAttempts(this.failedAttempts, "auth:login-fail", email);

    const newHash = await argon2.hash(dto.newPassword);
    await this.prisma.$transaction([
      this.prisma.user.update({
        where: { id: user.id },
        data: { passwordHash: newHash },
      }),
      this.prisma.passwordResetToken.update({
        where: { id: token.id },
        data: { usedAt: new Date() },
      }),
      this.prisma.refreshSession.updateMany({
        where: { userId: user.id, revokedAt: null },
        data: { revokedAt: new Date() },
      }),
    ]);

    this.realtime.emitSessionRevoked(user.id, "");
    return {
      message: "Đặt lại mật khẩu thành công. Bạn có thể đăng nhập bằng mật khẩu mới ngay bây giờ.",
    };
  }

  async changePassword(userId: string, dto: ChangePasswordDto) {
    if (dto.currentPassword === dto.newPassword) {
      throw new BadRequestException("Mật khẩu mới phải khác mật khẩu hiện tại.");
    }
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user || !user.isActive) {
      throw new UnauthorizedException("Tài khoản không còn hoạt động.");
    }
    const valid = await argon2.verify(user.passwordHash, dto.currentPassword);
    if (!valid) {
      throw new BadRequestException("Mật khẩu hiện tại không đúng.");
    }
    const newHash = await argon2.hash(dto.newPassword);
    await this.prisma.user.update({
      where: { id: user.id },
      data: { passwordHash: newHash },
    });
    await this.prisma.refreshSession.updateMany({
      where: { userId: user.id, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    const tokens = await this.createSession(user.id, user.email, user.role);
    this.realtime.emitSessionRevoked(user.id, tokens.sessionId);
    return tokens;
  }

  async refresh(rawToken: string | undefined) {
    if (!rawToken) throw new UnauthorizedException("Thiếu refresh token.");
    let payload: RefreshPayload;
    try { payload = await this.jwt.verifyAsync<RefreshPayload>(rawToken, { secret: process.env.JWT_REFRESH_SECRET! }); }
    catch { throw new UnauthorizedException("Refresh token không hợp lệ."); }

    const session = await this.prisma.refreshSession.findUnique({ where: { id: payload.sessionId }, include: { user: true } });
    if (!session || session.revokedAt || session.expiresAt < new Date() || session.tokenHash !== this.hashToken(rawToken) || !session.user.isActive) {
      this.realtime.invalidateSession(payload.sessionId);
      throw new UnauthorizedException("Phiên đăng nhập không còn hiệu lực.");
    }
    await this.prisma.refreshSession.update({ where: { id: session.id }, data: { revokedAt: new Date() } });
    this.realtime.invalidateSession(session.id);
    return this.createSession(session.user.id, session.user.email, session.user.role);
  }

  async logout(rawToken: string | undefined, accessToken?: string) {
    if (rawToken) {
      try {
        const payload = await this.jwt.verifyAsync<RefreshPayload>(rawToken, { secret: process.env.JWT_REFRESH_SECRET!, ignoreExpiration: true });
        await this.prisma.refreshSession.updateMany({ where: { id: payload.sessionId, revokedAt: null }, data: { revokedAt: new Date() } });
        this.realtime.invalidateSession(payload.sessionId);
      } catch {
        // ignore invalid refresh token
      }
    }
    if (accessToken) {
      try {
        const payload = await this.jwt.verifyAsync<AccessPayload>(accessToken, { secret: process.env.JWT_ACCESS_SECRET!, ignoreExpiration: true });
        if (payload.sessionId) {
          await this.prisma.refreshSession.updateMany({ where: { id: payload.sessionId, revokedAt: null }, data: { revokedAt: new Date() } });
          this.realtime.invalidateSession(payload.sessionId);
        }
      } catch {
        // ignore invalid access token
      }
    }
  }

  async session(accessToken?: string) {
    if (!accessToken) return { authenticated: false, user: null };
    try {
      const payload = await this.jwt.verifyAsync<AccessPayload>(accessToken, { secret: process.env.JWT_ACCESS_SECRET! });
      if (payload.sessionId) {
        const activeSession = await this.prisma.refreshSession.findUnique({
          where: { id: payload.sessionId },
          select: { revokedAt: true, expiresAt: true },
        });
        if (!activeSession || activeSession.revokedAt || activeSession.expiresAt < new Date()) {
          this.realtime.invalidateSession(payload.sessionId);
          return { authenticated: false, user: null, revoked: Boolean(activeSession?.revokedAt) };
        }
      }
      const user = await this.prisma.user.findUnique({ where: { id: payload.sub }, select: { id: true, email: true, fullName: true, role: true, isActive: true } });
      if (!user || !user.isActive) return { authenticated: false, user: null };
      return { authenticated: true, user: { id: user.id, email: user.email, fullName: user.fullName, role: user.role } };
    } catch {
      return { authenticated: false, user: null };
    }
  }

  private async createSession(userId: string, email: string, role: AccessPayload["role"]) {
    const sessionId = randomUUID();
    const accessPayload: AccessPayload = { sub: userId, email, role, sessionId };
    const refreshPayload: RefreshPayload = { sub: userId, sessionId, type: "refresh" };
    const accessToken = await this.jwt.signAsync(accessPayload, { secret: process.env.JWT_ACCESS_SECRET!, expiresIn: process.env.JWT_ACCESS_TTL as never });
    const refreshToken = await this.jwt.signAsync(refreshPayload, { secret: process.env.JWT_REFRESH_SECRET!, expiresIn: process.env.JWT_REFRESH_TTL as never });
    const refreshDays = Number(process.env.JWT_REFRESH_DAYS);
    const expiresAt = new Date(Date.now() + refreshDays * 24 * 60 * 60 * 1000);
    await this.prisma.refreshSession.create({ data: { id: sessionId, tokenHash: this.hashToken(refreshToken), userId, expiresAt } });
    this.realtime.setCachedSession({
      sessionId,
      userId,
      email,
      role,
      expiresAtMs: expiresAt.getTime(),
    });
    return { accessToken, refreshToken, sessionId };
  }
}
