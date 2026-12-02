import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseIntPipe,
  Post,
  Query,
} from '@nestjs/common';
import { Public } from '../security/decorators/public.decorator';
import { CreateTicketDto } from './dto/create-ticket.dto';
import { TicketAvailabilityQueryDto } from './dto/ticket-availability-query.dto';
import { TicketQueryDto } from './dto/ticket-query.dto';
import { TicketsService } from './tickets.service';

// Gestión administrativa, disponibilidad y confirmación ePayco de boletos (R15, R16, HU-GE-04 #18).
@Controller('tickets')
export class TicketsController {
  constructor(private readonly ticketsService: TicketsService) {}

  // Rutas fijas declaradas antes de :id para evitar colisiones de enrutamiento.
  @Get('availability')
  getAvailability(@Query() query: TicketAvailabilityQueryDto) {
    return this.ticketsService.getAvailability(query);
  }

  // Webhook público llamado por ePayco (form-urlencoded o JSON); validado con firma x_signature.
  @Public()
  @Post('epayco/confirmation')
  @HttpCode(HttpStatus.OK)
  confirmEpaycoPayment(@Body() payload: Record<string, unknown>) {
    return this.ticketsService.handleEpaycoConfirmation(payload);
  }

  @Get()
  findAll(@Query() query: TicketQueryDto) {
    return this.ticketsService.findAll(query);
  }

  @Get(':id')
  findOne(@Param('id', ParseIntPipe) id: number) {
    return this.ticketsService.findOne(id);
  }

  @Post()
  create(@Body() dto: CreateTicketDto) {
    return this.ticketsService.create(dto);
  }

  @Delete(':id')
  remove(@Param('id', ParseIntPipe) id: number) {
    return this.ticketsService.remove(id);
  }
}
