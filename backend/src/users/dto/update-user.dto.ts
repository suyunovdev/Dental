import { OmitType, PartialType } from '@nestjs/swagger';
import { CreateUserDto } from './create-user.dto.js';

/** api.md 4.2: login va parol bu yerda o'zgarmaydi (parol — reset-password orqali). */
export class UpdateUserDto extends PartialType(
  OmitType(CreateUserDto, ['password', 'username'] as const),
) {}
