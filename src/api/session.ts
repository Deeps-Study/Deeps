import { api } from './index';
import { redis } from '@/lib/redis';
import { errorSummary } from '@/utils/errorSummary';

export interface TokenPair {
    accessToken: string;
    refreshToken: string;
}

// Redis 자체의 만료 기능(EX)을 사용하므로 초 단위 TTL 정의
const ACCESS_TOKEN_TTL_SEC = 50 * 60; // 50분 (3000초)
// 갱신 직전의 Refresh Token을 받아 주는 시간
const GRACE_TTL_SEC = 30;

const tokenKey = (refreshToken: string) => `token:${refreshToken}`;
// 유예 동안 이전·새 Refresh Token을 서로 찾는 키
const nextKey = (refreshToken: string) => `next:${refreshToken}`;
const prevKey = (refreshToken: string) => `prev:${refreshToken}`;

// 단일 인스턴스 내에서 찰나의 순간에 백엔드 /auth/token 중복 호출을 막아주는 Promise 홀더
const inFlightRotations = new Map<string, Promise<TokenPair | null>>();

/* Redis에 Access Token 캐싱 */
export async function cacheAccessToken(
    refreshToken: string,
    accessToken: string,
): Promise<void> {
    try {
        await redis.set(tokenKey(refreshToken), accessToken, {
            ex: ACCESS_TOKEN_TTL_SEC, // Redis가 50분 뒤 자동 삭제
        });
    } catch (error) {
        console.error('Redis 캐시 저장 실패:', errorSummary(error));
    }
}

/* 세션 삭제 - 로그아웃 시 Redis에서 해당 키 삭제 */
export async function clearSession(refreshToken: string): Promise<void> {
    try {
        await redis.del(
            tokenKey(refreshToken),
            nextKey(refreshToken),
            prevKey(refreshToken),
        );
    } catch (error) {
        console.error('Redis 세션 삭제 실패:', errorSummary(error));
    }
}

/* 유예 중에 갱신으로 이어진 Refresh Token(이전·새 것)까지 모은다 - 로그아웃·탈퇴용 */
export async function linkedRefreshTokens(
    refreshTokens: string[],
): Promise<string[]> {
    try {
        const linked = await Promise.all(
            refreshTokens.flatMap((token) => [
                redis.get<string>(nextKey(token)),
                redis.get<string>(prevKey(token)),
            ]),
        );
        const found = linked.filter((token): token is string => !!token);
        return [...new Set([...refreshTokens, ...found])];
    } catch (error) {
        console.error('Redis 캐시 조회 실패:', errorSummary(error));
        return refreshTokens;
    }
}

/* Redis에 캐시된 Access Token만 조회(갱신하지 않음) - 페이지용 */
export async function getCachedAccessToken(
    refreshToken: string,
): Promise<string | null> {
    try {
        const cached = await redis.get<string>(tokenKey(refreshToken));
        return typeof cached === 'string' && cached ? cached : null;
    } catch (error) {
        console.error('Redis 캐시 조회 실패:', errorSummary(error));
        return null;
    }
}

/* Access Token 조회 - Redis 조회를 먼저 수행. proxy와 Route Handler에서만 부른다. */
export async function getAccessToken(
    refreshToken: string,
): Promise<TokenPair | null> {
    try {
        // Redis에서 Access Token과, 이미 갱신된 토큰이면 새 Refresh Token을 조회
        const [cachedAccessToken, nextRefreshToken] = await Promise.all([
            redis.get<string>(tokenKey(refreshToken)),
            redis.get<string>(nextKey(refreshToken)),
        ]);

        // 캐시에 살아있다면 백엔드 요청 없이 즉시 반환
        if (cachedAccessToken && typeof cachedAccessToken === 'string') {
            return {
                accessToken: cachedAccessToken,
                refreshToken: nextRefreshToken || refreshToken,
            };
        }
    } catch (error) {
        console.error('Redis 캐시 조회 실패:', errorSummary(error));
    }

    // 캐시에 없을 때만 백엔드로 토큰 회전 요청 (중복 방지 Promise 큐 사용)
    const inFlight = inFlightRotations.get(refreshToken);
    if (inFlight) return inFlight;

    const rotation = rotate(refreshToken).finally(() => {
        inFlightRotations.delete(refreshToken);
    });
    inFlightRotations.set(refreshToken, rotation);
    return rotation;
}

/* 백엔드 /auth/token 호출 및 회전 */
async function rotate(refreshToken: string): Promise<TokenPair | null> {
    try {
        const { data } = await api.post<TokenPair>('/auth/token', {
            refreshToken,
        });

        // 1) 새로 발급받은 Refresh Token은 50분 동안 정상 저장
        await cacheAccessToken(data.refreshToken, data.accessToken);

        // 2) 직전에 사용된 '구 Refresh Token'도 30초 동안은 새 Access Token을 가리키도록 유예 등록
        //    이유: 다른 서버리스 인스턴스나 클라이언트가 밀리초 차이로 구 쿠키를 들고 와도
        //          백엔드를 또 찌르지 않고 30초 캐시에서 꺼내 쓰도록 하여 401 및 Ping-Pong 원천 차단
        if (refreshToken !== data.refreshToken) {
            try {
                // 새 Refresh Token을 먼저 써서, 유예 토큰을 읽은 요청이 새 쿠키도 저장하게 한다.
                const ex = GRACE_TTL_SEC;
                await Promise.all([
                    redis.set(nextKey(refreshToken), data.refreshToken, { ex }),
                    redis.set(prevKey(data.refreshToken), refreshToken, { ex }),
                    redis.set(tokenKey(refreshToken), data.accessToken, { ex }),
                ]);
            } catch (e) {
                console.error('Grace token 저장 실패:', errorSummary(e));
            }
        }

        return data;
    } catch (error) {
        console.error('토큰 회전(/auth/token) 실패:', errorSummary(error));
        return null;
    }
}
