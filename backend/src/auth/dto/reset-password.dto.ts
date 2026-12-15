import { IsEmail, IsString, Length, MinLength } from "class-validator";

export class ResetPasswordDto {
  @IsEmail({}, { message: "Email không hợp lệ." })
  email!: string;

  @IsString()
  @Length(6, 6, { message: "Mã xác nhận cần đúng 6 chữ số." })
  code!: string;

  @IsString()
  @MinLength(8, { message: "Mật khẩu mới cần tối thiểu 8 ký tự." })
  newPassword!: string;
}
