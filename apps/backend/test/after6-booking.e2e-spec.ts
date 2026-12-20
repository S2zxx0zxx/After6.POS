
/* eslint-disable @typescript-eslint/no-unsafe-assignment, @typescript-eslint/no-unsafe-member-access -- Supertest JSON results are inspected here. */
import { execFile } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { promisify } from 'node:util';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import cookieParser from 'cookie-parser';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { configureJsonBodyParsers } from '../src/common/json-body-parsers';
import { PrismaService } from '../src/prisma/prisma.service';

const run = process.env.AFTER6_BOOKING_E2E === '1' ? describe : describe.skip;
const branch = 'demo-branch';
const integration = '/api/v1/integrations/locations/' + branch + '/reservations';
const phone = '+919000004967';
const idempotency = randomUUID();
const guest = 'After 6 E2E Booking ' + idempotency.slice(0, 8);
const api = '/api/v1';

run('After 6 website booking into POS', () => {
  let app: NestExpressApplication;
  let prisma: PrismaService;
  let staff: ReturnType<typeof request.agent>;
  let key: {id: string; token: string};
  const booking = {
    customerName: guest, phone, guestCount: 2,
    reservedAt: new Date(Date.now() + 7 * 86400000).toISOString(),
    specialRequests: 'Quiet area',
  };
  beforeAll(async () => {
    const testing = await Test.createTestingModule({imports:[AppModule]}).compile();
    app = testing.createNestApplication<NestExpressApplication>({rawBody:true});
    configureJsonBodyParsers(app);
    app.use(cookieParser());
    app.setGlobalPrefix('api');
    await app.listen(0,'127.0.0.1');
    prisma = app.get(PrismaService);
    await prisma.reservation.deleteMany({where:{branchId:branch, phone, customerName:{startsWith:'After 6 E2E Booking '}}});
    await prisma.customer.deleteMany({where:{branchId:branch, phoneKey:phone.slice(-10), name:{startsWith:'After 6 E2E Booking '}}});
    staff = request.agent(app.getHttpServer());
    await staff.post(api+'/auth/login').send({email:'owner@demo.local',password:'Password123!'}).expect(201);
    const res = await staff.post(api+'/integration-api-keys').send({name:guest, branchId:branch, scopes:['reservations:write']}).expect(201);
    key = res.body;
  }, 30000);
  afterAll(async () => {
    if (key) await staff.delete(api+'/integration-api-keys/'+key.id);
    if (prisma) {
      await prisma.reservation.deleteMany({where:{branchId:branch, customerName:guest}});
      await prisma.customer.deleteMany({where:{branchId:branch, phoneKey:phone.slice(-10), name:guest}});
    }
    if(app) await app.close();
  });
  it('shows one online reservation and one opted-out customer when a submission is repeated', async () => {
    const place = (body: typeof booking, id: string) => request(app.getHttpServer())
      .post(integration).set('Authorization','Bearer '+key.token).set('Idempotency-Key',id).send(body);
    const worker = process.env.AFTER6_BOOKING_BRIDGE_TEST;
    let bookingId: string;
    if (worker) {
      const {stdout} = await promisify(execFile)(process.execPath, [worker], {
        env:{...process.env, LOCAL_TEST_POS:await app.getUrl(), LOCAL_TEST_BOOKING_TOKEN:key.token,
          LOCAL_TEST_IDEMPOTENCY:idempotency, LOCAL_TEST_BOOKING_NAME:guest, LOCAL_TEST_PHONE:phone},
      });
      bookingId = (JSON.parse(stdout) as {id:string}).id;
    } else {
      bookingId = (await place(booking,idempotency).expect(201)).body.id;
    }
    const replay = await place(booking,idempotency).expect(201);
    expect(replay.body.id).toBe(bookingId);
    const reservations = await staff.get(api+'/reservations?branchId='+branch).expect(200);
    expect(reservations.body).toEqual(expect.arrayContaining([expect.objectContaining({id:bookingId,channel:'ONLINE',customerName:guest,status:'RESERVED'})]));
    const newId = randomUUID();
    const repeat = await place({...booking, phone:phone.slice(-10), customerName:guest},newId).expect(201);
    expect(repeat.body.id).not.toBe(bookingId);
    const customers = await staff.get(api+'/customers?branchId='+branch+'&search='+encodeURIComponent(guest)).expect(200);
    const rows = Array.isArray(customers.body) ? customers.body : customers.body.items;
    expect(rows).toEqual([expect.objectContaining({name:guest,phone,marketingOptOut:true})]);
  },30000);
});
