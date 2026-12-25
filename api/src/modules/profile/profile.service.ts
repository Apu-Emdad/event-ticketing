import {
  BadRequestException,
  ConflictException,
  HttpStatus,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import * as argon2 from 'argon2';
import type { Result } from '../../common/interfaces/result.interface.js';
import { PrismaService } from '../../infra/prisma/prisma.service.js';
import { AuthService } from '../auth/auth.service.js';
import type { AuthResult, AuthUser } from '../auth/auth.types.js';
import { EmailTokenService } from '../auth/email-token.service.js';
import { toSafeUser } from '../../common/utils/safe-user.util.js';
import { TokenService } from '../../infra/token/token.service.js';
import { ChangePasswordDto, UpdateProfileDto } from './profile.dto.js';

@Injectable()
export class ProfileService {
  private readonly logger = new Logger(ProfileService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly authService: AuthService,
    private readonly tokenService: TokenService,
    private readonly emailTokenService: EmailTokenService,
  ) {}

  async updateProfile(
    authUser: AuthUser,
    dto: UpdateProfileDto,
  ): Promise<Result> {
    const user = await this.prisma.user.findUnique({
      where: { uid: authUser.uid },
      select: { id: true, userName: true, email: true },
    });

    if (!user) {
      throw new NotFoundException('User not found');
    }

    const taken = await this.prisma.user.findFirst({
      where: {
        id: { not: user.id },
        OR: [{ userName: dto.userName }, { email: dto.email }],
      },
      select: { userName: true },
    });

    if (taken) {
      throw new ConflictException(
        taken.userName === dto.userName
          ? 'Username is already taken'
          : 'Email is already registered',
      );
    }

    const emailChanged = dto.email !== user.email;
    const updated = await this.prisma.user.update({
      where: { id: user.id },
      data: {
        userName: dto.userName,
        email: dto.email,
        ...(emailChanged && { emailVerifiedAt: null }),
      },
      include: { roleInfo: true },
    });

    // a failed email must not undo the change
    if (emailChanged) {
      await this.emailTokenService
        .sendVerifyEmail(updated)
        .catch((error: unknown) =>
          this.logger.error(
            `Could not send the verify email to user ${updated.uid}: ${error instanceof Error ? error.message : String(error)}`,
          ),
        );
    }

    return {
      status: HttpStatus.OK,
      message: emailChanged
        ? 'Profile updated. We sent a link to verify your new email.'
        : 'Profile updated successfully',
      data: toSafeUser(updated),
    };
  }

  async changePassword(
    authUser: AuthUser,
    dto: ChangePasswordDto,
  ): Promise<AuthResult> {
    const user = await this.prisma.user.findUnique({
      where: { uid: authUser.uid },
      select: { id: true, passwordHash: true },
    });

    if (!user) {
      throw new NotFoundException('User not found');
    }

    if (!(await argon2.verify(user.passwordHash, dto.currentPassword))) {
      throw new BadRequestException('Current password is incorrect');
    }

    const updated = await this.prisma.user.update({
      where: { id: user.id },
      data: { passwordHash: await argon2.hash(dto.newPassword) },
      include: { roleInfo: true },
    });

    await this.tokenService.revokeAll(updated.uid);
    const { tokens, ...refresh } = await this.authService.issueTokens(updated);

    return {
      ...refresh,
      result: {
        status: HttpStatus.OK,
        message: 'Password changed. Other sessions were logged out.',
        data: { ...tokens, user: toSafeUser(updated) },
      },
    };
  }
}
