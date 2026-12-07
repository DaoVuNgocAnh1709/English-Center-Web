import { createHash, randomUUID } from "node:crypto";
import {
  BadRequestException,
  ConflictException,
  HttpException,
  HttpStatus,
  Injectable,
  UnauthorizedException,
} from "@nestjs/common";
import { JwtService } from "@nestjs/jwt";
import { Role } from "@prisma/client";
import * as argon2 from "argon2";
import { PrismaService } from "../prisma/prisma.service";
import { RealtimeService } from "../realtime/realtime.service";
import { AccessPayload, RefreshPayload } from "./auth.types";
import { ChangePasswordDto } from "./dto/change-password.dto";
import { LoginDto } from "./dto/login.dto";
import { RegisterDto } from "./dto/register.dto";

const MAX_FAILED_LOGIN_ATTEMPTS = 5;
const LOCKOUT_DURATION_MS = 5 * 60 * 1000;

@Injectable()
export class AuthService {
  private readonly failedAttempts = new Map<
    string,
    { count: number; lockedUntilMs: number }
  >();

  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
    private readonly realtime: RealtimeService,
  ) {}

  private hashToken(token: string) { return createHash("sha256").update(token).digest("hex"); }

  private assertNotLocked(email: string) {
    const entry = this.failedAttempts.get(email);
    if (!entry) return;
    if (entry.lockedUntilMs > Date.now()) {
      const remainingMinutes = Math.max(
        1,
        Math.ceil((entry.lockedUntilMs - Date.now()) / 60_000),
      );
      throw new HttpException(
        `Bạn đã nhập sai mật khẩu quá ${MAX_FAILED_LOGIN_ATTEMPTS} lần. Vui lòng thử lại sau ${remainingMinutes} phút.`,
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
    if (entry.lockedUntilMs > 0 && entry.lockedUntilMs <= Date.now()) {
      this.failedAttempts.delete(email);
    }
  }

  private recordFailedAttempt(email: string) {
    if (this.failedAttempts.size > 10_000) {
      this.failedAttempts.clear();
    }
    const prev = this.failedAttempts.get(email) || { count: 0, lockedUntilMs: 0 };
    const nextCount = prev.count + 1;
    const lockedUntilMs =
      nextCount >= MAX_FAILED_LOGIN_ATTEMPTS ? Date.now() + LOCKOUT_DURATION_MS : 0;
    this.failedAttempts.set(email, { count: nextCount, lockedUntilMs });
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
    this.assertNotLocked(email);
    const user = await this.prisma.user.findUnique({ where: { email } });
    if (!user || !user.isActive || !(await argon2.verify(user.passwordHash, dto.password))) {
      this.recordFailedAttempt(email);
      throw new UnauthorizedException("Email hoặc mật khẩu không đúng.");
    }
    this.failedAttempts.delete(email);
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

