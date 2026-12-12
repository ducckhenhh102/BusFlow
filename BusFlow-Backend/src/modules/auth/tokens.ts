import { JwtService } from '@nestjs/jwt';
import { loadEnv } from '../../config/env';
import { JwtPayload } from '../rbac/perms';

export async function signTokenPair(jwt: JwtService, payload: JwtPayload) {
  const env = loadEnv();
  const [accessToken, refreshToken] = await Promise.all([
    jwt.signAsync(payload, { secret: env.JWT_SECRET, expiresIn: '15m' }),
    jwt.signAsync(payload, { secret: env.JWT_REFRESH_SECRET, expiresIn: '7d' }),
  ]);
  return { accessToken, refreshToken };
}
