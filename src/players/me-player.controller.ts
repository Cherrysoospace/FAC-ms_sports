import { Body, Controller, Get, Patch, Post } from '@nestjs/common';
import { CurrentUser } from '../security/decorators/current-user.decorator';
import type { AuthenticatedUser } from '../security/authenticated-user';
import { PlayerProfileService } from './player-profile.service';
import { RegisterMyPlayerDto } from './dto/register-my-player.dto';
import { UpdateMyPlayerDto } from './dto/update-my-player.dto';

@Controller('me/player')
export class MePlayerController {
  constructor(private readonly playerProfileService: PlayerProfileService) {}

  @Get()
  findMyProfile(@CurrentUser() user: AuthenticatedUser) {
    return this.playerProfileService.findMyProfile(user);
  }

  @Post()
  registerMyProfile(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: RegisterMyPlayerDto,
  ) {
    return this.playerProfileService.registerMyProfile(user, dto);
  }

  @Patch()
  updateMyProfile(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: UpdateMyPlayerDto,
  ) {
    return this.playerProfileService.updateMyProfile(user, dto);
  }
}
