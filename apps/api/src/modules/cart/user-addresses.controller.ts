import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
  UnauthorizedException,
} from '@nestjs/common';
import { ApiBearerAuth, ApiBody, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';

import { CurrentUser, type AuthContext } from '@/common/index.js';

import { UserAddressResponseDto } from './cart.response.js';
import { CreateUserAddressDto, UpdateUserAddressDto } from './dto/index.js';
import { UserAddressesService } from './user-addresses.service.js';

@ApiTags('User Addresses')
@ApiBearerAuth()
@Controller('user-addresses')
export class UserAddressesController {
  constructor(private readonly addressService: UserAddressesService) {}

  @Get()
  @ApiOperation({ summary: 'Lấy sổ địa chỉ nhận nông sản của tôi' })
  @ApiResponse({ status: 200, type: [UserAddressResponseDto] })
  async getMyAddresses(@CurrentUser() user?: AuthContext): Promise<UserAddressResponseDto[]> {
    if (!user?.id) throw new UnauthorizedException('Vui lòng đăng nhập để xem sổ địa chỉ');
    return this.addressService.getMyAddresses(user.id);
  }

  @Post()
  @ApiOperation({ summary: 'Thêm địa chỉ nhận nông sản mới' })
  @ApiBody({ type: CreateUserAddressDto })
  @ApiResponse({ status: 201, type: UserAddressResponseDto })
  async createAddress(
    @Body() dto: CreateUserAddressDto,
    @CurrentUser() user?: AuthContext,
  ): Promise<UserAddressResponseDto> {
    if (!user?.id) throw new UnauthorizedException('Vui lòng đăng nhập để thêm địa chỉ');
    return this.addressService.createAddress(user.id, dto);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Cập nhật thông tin địa chỉ nhận nông sản' })
  @ApiBody({ type: UpdateUserAddressDto })
  @ApiResponse({ status: 200, type: UserAddressResponseDto })
  async updateAddress(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateUserAddressDto,
    @CurrentUser() user?: AuthContext,
  ): Promise<UserAddressResponseDto> {
    if (!user?.id) throw new UnauthorizedException('Vui lòng đăng nhập để cập nhật địa chỉ');
    return this.addressService.updateAddress(user.id, id, dto);
  }

  @Put(':id/default')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Đặt địa chỉ làm mặc định' })
  @ApiResponse({ status: 204 })
  async setDefault(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user?: AuthContext,
  ): Promise<void> {
    if (!user?.id) throw new UnauthorizedException('Vui lòng đăng nhập');
    await this.addressService.setDefaultAddress(user.id, id);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Xóa địa chỉ nhận nông sản' })
  @ApiResponse({ status: 204 })
  async deleteAddress(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user?: AuthContext,
  ): Promise<void> {
    if (!user?.id) throw new UnauthorizedException('Vui lòng đăng nhập');
    await this.addressService.deleteAddress(user.id, id);
  }
}
