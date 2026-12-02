import { ApiProperty, ApiPropertyOptional, PartialType } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  IsBoolean,
  IsDivisibleBy,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

/** api.md 3: ServiceCategory */
export class CategoryDto {
  @ApiProperty() id!: number;
  @ApiProperty() name!: string;
  @ApiProperty() sortOrder!: number;
  @ApiProperty() isActive!: boolean;
}

export class CreateCategoryDto {
  @ApiProperty({ example: 'Terapiya' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  name!: string;

  @ApiPropertyOptional({ example: 1 })
  @IsOptional()
  @IsInt()
  @Min(0)
  sortOrder?: number;
}

export class UpdateCategoryDto extends PartialType(CreateCategoryDto) {
  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

/** api.md 3: ServiceItem */
export class ServiceItemDto {
  @ApiProperty() id!: number;
  @ApiProperty() categoryId!: number;
  @ApiProperty() categoryName!: string;
  @ApiProperty({ type: String, nullable: true }) code!: string | null;
  @ApiProperty() name!: string;
  @ApiProperty({ description: "So'm, butun son" }) price!: number;
  @ApiProperty() durationMin!: number;
  @ApiProperty() isActive!: boolean;
}

export class ServiceQueryDto {
  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  categoryId?: number;

  @ApiPropertyOptional({ description: "Nomi yoki kodi bo'yicha" })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  search?: string;

  @ApiPropertyOptional({ type: Boolean, description: 'Nofaol xizmat va toifalar ham' })
  @IsOptional()
  @Transform(({ value }) => (value === 'true' ? true : value === 'false' ? false : value))
  @IsBoolean()
  includeInactive?: boolean;
}

export class CreateServiceDto {
  @ApiProperty() @IsInt() categoryId!: number;

  @ApiProperty({ example: 'Kariesni davolash (plomba)' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  name!: string;

  @ApiProperty({ example: 350000, description: "So'm, butun son >= 0" })
  @IsInt({ message: "Narx butun son bo'lsin" })
  @Min(0)
  price!: number;

  @ApiPropertyOptional({ example: 30, minimum: 5, maximum: 240 })
  @IsOptional()
  @IsInt()
  @Min(5)
  @Max(240)
  @IsDivisibleBy(5, { message: "Davomiylik 5 daqiqaga karrali bo'lsin" })
  durationMin?: number;

  @ApiPropertyOptional({ type: String, nullable: true, example: 'T-02' })
  @IsOptional()
  @IsString()
  @MaxLength(20)
  code?: string | null;
}

export class UpdateServiceDto extends PartialType(CreateServiceDto) {
  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

/** Tashrif va davolash rejasi uchun (T-38, T-39) */
export interface ActiveService {
  id: number;
  name: string;
  price: number;
  durationMin: number;
}
