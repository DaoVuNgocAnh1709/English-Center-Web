import { Test } from "@nestjs/testing";
import { JwtModule } from "@nestjs/jwt";
import { BadRequestException, HttpException, HttpStatus, UnauthorizedException } from "@nestjs/common";
import * as argon2 from "argon2";
import { AuthService } from "./auth.service";
import { PrismaService } from "../prisma/prisma.service";
import { RealtimeService } from "../realtime/realtime.service";

describe("AuthService", () => {
  beforeAll(() => {
    process.env.JWT_ACCESS_SECRET = "test-access-secret-at-least-32-chars-long";
    process.env.JWT_REFRESH_SECRET = "test-refresh-secret-at-least-32-chars-long";
    process.env.JWT_ACCESS_TTL = "15m";
    process.env.JWT_REFRESH_TTL = "7d";
    process.env.JWT_REFRESH_DAYS = "7";
  });

  it("is defined", async () => {
    const module = await Test.createTestingModule({
      imports: [JwtModule.register({})],
      providers: [
        AuthService,
        { provide: PrismaService, useValue: {} },
        {
          provide: RealtimeService,
          useValue: {
            emitSessionRevoked: jest.fn(),
            invalidateSession: jest.fn(),
            setCachedSession: jest.fn(),
          },
        },
      ],
    }).compile();
    expect(module.get(AuthService)).toBeDefined();
  });

  it("locks login temporarily after 5 consecutive failed password attempts", async () => {
    const passwordHash = await argon2.hash("CorrectPass123");
    const prisma = {
      user: {
        findUnique: jest.fn().mockResolvedValue({
          id: "u1",
          email: "student@test.local",
          role: "STUDENT",
          isActive: true,
          passwordHash,
        }),
      },
      refreshSession: {
        updateMany: jest.fn(),
        create: jest.fn(),
      },
    };
    const module = await Test.createTestingModule({
      imports: [JwtModule.register({})],
      providers: [
        AuthService,
        { provide: PrismaService, useValue: prisma },
        {
          provide: RealtimeService,
          useValue: {
            emitSessionRevoked: jest.fn(),
            invalidateSession: jest.fn(),
            setCachedSession: jest.fn(),
          },
        },
      ],
    }).compile();
    const service = module.get(AuthService);

    for (let i = 0; i < 5; i++) {
      await expect(
        service.login({ email: "student@test.local", password: "WrongPassword1" }),
      ).rejects.toThrow(UnauthorizedException);
    }

    try {
      await service.login({ email: "student@test.local", password: "CorrectPass123" });
      fail("Expected lockout HttpException");
    } catch (err) {
      expect(err).toBeInstanceOf(HttpException);
      expect((err as HttpException).getStatus()).toBe(HttpStatus.TOO_MANY_REQUESTS);
    }
  });

  it("changes password and revokes previous sessions when current password matches", async () => {
    const oldHash = await argon2.hash("OldPass123");
    const prisma = {
      user: {
        findUnique: jest.fn().mockResolvedValue({
          id: "u2",
          email: "teacher@test.local",
          role: "TEACHER",
          isActive: true,
          passwordHash: oldHash,
        }),
        update: jest.fn().mockResolvedValue({}),
      },
      refreshSession: {
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
        create: jest.fn().mockResolvedValue({}),
      },
    };
    const realtime = {
      emitSessionRevoked: jest.fn(),
      invalidateSession: jest.fn(),
      setCachedSession: jest.fn(),
    };
    const module = await Test.createTestingModule({
      imports: [JwtModule.register({})],
      providers: [
        AuthService,
        { provide: PrismaService, useValue: prisma },
        { provide: RealtimeService, useValue: realtime },
      ],
    }).compile();
    const service = module.get(AuthService);

    await expect(
      service.changePassword("u2", {
        currentPassword: "WrongOldPass",
        newPassword: "NewStrongPass123",
      }),
    ).rejects.toThrow(BadRequestException);

    const tokens = await service.changePassword("u2", {
      currentPassword: "OldPass123",
      newPassword: "NewStrongPass123",
    });
    expect(tokens.accessToken).toBeTruthy();
    expect(prisma.user.update).toHaveBeenCalledTimes(1);
    expect(prisma.refreshSession.updateMany).toHaveBeenCalledTimes(1);
    expect(realtime.emitSessionRevoked).toHaveBeenCalledWith("u2", tokens.sessionId);
  });

  it("issues a 6-digit reset code in dev and resets password with valid code while revoking sessions", async () => {
    let savedHash = "";
    const prisma = {
      user: {
        findUnique: jest.fn().mockResolvedValue({
          id: "u3",
          email: "student3@test.local",
          fullName: "Học viên Test",
          role: "STUDENT",
          isActive: true,
          passwordHash: await argon2.hash("InitialPass123"),
        }),
        update: jest.fn().mockResolvedValue({}),
      },
      passwordResetToken: {
        updateMany: jest.fn().mockResolvedValue({ count: 0 }),
        create: jest.fn().mockImplementation(({ data }: { data: { codeHash: string } }) => {
          savedHash = data.codeHash;
          return Promise.resolve({ id: "prt-1", ...data });
        }),
        findFirst: jest.fn().mockImplementation(({ where }: { where: { codeHash: string } }) => {
          if (where.codeHash === savedHash) {
            return Promise.resolve({
              id: "prt-1",
              userId: "u3",
              codeHash: savedHash,
              usedAt: null,
              expiresAt: new Date(Date.now() + 10 * 60 * 1000),
            });
          }
          return Promise.resolve(null);
        }),
        update: jest.fn().mockResolvedValue({}),
      },
      refreshSession: {
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
      },
      $transaction: jest.fn().mockImplementation((ops: Promise<unknown>[]) => Promise.all(ops)),
    };
    const realtime = {
      emitSessionRevoked: jest.fn(),
      invalidateSession: jest.fn(),
      setCachedSession: jest.fn(),
    };
    const module = await Test.createTestingModule({
      imports: [JwtModule.register({})],
      providers: [
        AuthService,
        { provide: PrismaService, useValue: prisma },
        { provide: RealtimeService, useValue: realtime },
      ],
    }).compile();
    const service = module.get(AuthService);

    const forgotRes = await service.forgotPassword({ email: "student3@test.local" });
    expect("devCode" in forgotRes && typeof forgotRes.devCode === "string").toBe(true);
    const devCode = (forgotRes as { devCode: string }).devCode;
    expect(devCode).toMatch(/^\d{6}$/);

    // Wrong code must be rejected
    await expect(
      service.resetPassword({
        email: "student3@test.local",
        code: "000000",
        newPassword: "ResetStrong123",
      }),
    ).rejects.toThrow(BadRequestException);

    // Valid code updates password & revokes sessions
    const resetRes = await service.resetPassword({
      email: "student3@test.local",
      code: devCode,
      newPassword: "ResetStrong123",
    });
    expect(resetRes.message).toContain("thành công");
    expect(prisma.user.update).toHaveBeenCalledTimes(1);
    expect(prisma.refreshSession.updateMany).toHaveBeenCalledTimes(1);
    expect(realtime.emitSessionRevoked).toHaveBeenCalledWith("u3", "");
  });
});
