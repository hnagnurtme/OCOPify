import { Module } from '@nestjs/common';

import { AuthModule } from '@/modules/auth/index.js';

import { AdminUsersController } from './admin-users.controller.js';
import { UsersRepository } from './users.repository.js';
import { UsersService } from './users.service.js';

@Module({
  // `AuthModule` for `AuthService.forgotPassword`: the reset mail is the existing flow, not a copy.
  imports: [AuthModule],
  controllers: [AdminUsersController],
  providers: [UsersRepository, UsersService],
})
export class UsersModule {}
