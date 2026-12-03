import { Test } from "@nestjs/testing";
import { JwtModule } from "@nestjs/jwt";
import { AuthService } from "./auth.service";
import { PrismaService } from "../prisma/prisma.service";
import { RealtimeService } from "../realtime/realtime.service";

describe("AuthService", () => {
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
});

