import { Body, Controller, Get, HttpCode, Post, Req, Res, UseGuards } from "@nestjs/common";
import { ApiTags } from "@nestjs/swagger";
import { Request, Response } from "express";
import { AuthService } from "./auth.service";
import { CurrentUser } from "./current-user.decorator";
import { ChangePasswordDto } from "./dto/change-password.dto";
import { ForgotPasswordDto } from "./dto/forgot-password.dto";
import { LoginDto } from "./dto/login.dto";
import { RegisterDto } from "./dto/register.dto";
import { ResetPasswordDto } from "./dto/reset-password.dto";
import { JwtAuthGuard } from "./jwt-auth.guard";
import { AccessPayload } from "./auth.types";

@ApiTags("auth")
@Controller("auth")
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  private setCookies(response: Response, tokens: { accessToken: string; refreshToken: string }) {
    const secure = process.env.NODE_ENV === "production";
    response.cookie("access_token", tokens.accessToken, { httpOnly: true, secure, sameSite: "lax", path: "/", maxAge: 2 * 60 * 60 * 1000 });
    response.cookie("refresh_token", tokens.refreshToken, { httpOnly: true, secure, sameSite: "lax", path: "/", maxAge: 7 * 24 * 60 * 60 * 1000 });
  }

  @Post("register")
  @HttpCode(201)
  async register(@Body() dto: RegisterDto, @Res({ passthrough: true }) response: Response) {
    this.setCookies(response, await this.auth.register(dto));
    return { message: "Đăng ký tài khoản thành công." };
  }

  @Post("login")
  @HttpCode(200)
  async login(@Body() dto: LoginDto, @Res({ passthrough: true }) response: Response) {
    this.setCookies(response, await this.auth.login(dto));
    return { message: "Đăng nhập thành công." };
  }

  @Post("refresh")
  @HttpCode(200)
  async refresh(@Req() request: Request, @Res({ passthrough: true }) response: Response) {
    this.setCookies(response, await this.auth.refresh(request.cookies?.refresh_token));
    return { message: "Đã làm mới phiên đăng nhập." };
  }

  @Post("logout")
  @HttpCode(204)
  async logout(@Req() request: Request, @Res({ passthrough: true }) response: Response) {
    await this.auth.logout(request.cookies?.refresh_token, request.cookies?.access_token);
    const secure = process.env.NODE_ENV === "production";
    response.clearCookie("access_token", { httpOnly: true, secure, sameSite: "lax", path: "/" });
    response.clearCookie("refresh_token", { httpOnly: true, secure, sameSite: "lax", path: "/" });
    response.clearCookie("refresh_token", { httpOnly: true, secure, sameSite: "lax", path: "/api/auth" });
  }

  @Get("me")
  @UseGuards(JwtAuthGuard)
  me(@CurrentUser() user: AccessPayload) { return user; }

  @Post("forgot-password")
  @HttpCode(200)
  forgotPassword(@Body() dto: ForgotPasswordDto) {
    return this.auth.forgotPassword(dto);
  }

  @Post("reset-password")
  @HttpCode(200)
  resetPassword(@Body() dto: ResetPasswordDto) {
    return this.auth.resetPassword(dto);
  }

  @Post("change-password")
  @HttpCode(200)
  @UseGuards(JwtAuthGuard)
  async changePassword(
    @CurrentUser() user: AccessPayload,
    @Body() dto: ChangePasswordDto,
    @Res({ passthrough: true }) response: Response,
  ) {
    this.setCookies(response, await this.auth.changePassword(user.sub, dto));
    return { message: "Đổi mật khẩu thành công." };
  }

  @Get("session")
  async session(@Req() request: Request, @Res({ passthrough: true }) response: Response) {
    const current = await this.auth.session(request.cookies?.access_token);
    if (current.authenticated) return current;
    if (request.cookies?.refresh_token) {
      try {
        const refreshed = await this.auth.refresh(request.cookies.refresh_token);
        this.setCookies(response, refreshed);
        return this.auth.session(refreshed.accessToken);
      } catch {
        // ignore expired or invalid refresh token
      }
    }
    return current;
  }
}

