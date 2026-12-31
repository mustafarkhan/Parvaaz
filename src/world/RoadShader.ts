import { REAL_TERRAIN_SIZE_M } from './TerrainGrid';

export const ROAD_CELLS = 2048;
export const ROAD_CELL_M = REAL_TERRAIN_SIZE_M / ROAD_CELLS;

/** Draws the roads that `roadGrid` in Towns.ts has written into the grid. */
export const ROADS_GLSL = /* glsl */ `
  uniform sampler2D tRoads;
  uniform bool uRoads;
  /** Asphalt (x), painted line (y), street lamps (z) and how built-up it is (w). parkAt tells the parks around famous sights. */
  float parkAt;
  vec4 roadsAt(vec2 p, float px) {
    vec4 sum = vec4(0.0);
    parkAt = 0.0;
    vec2 g = p / ${ROAD_CELL_M.toFixed(4)} + ${ROAD_CELLS / 2}.0 - 0.5, f = fract(g);
    ivec2 at = ivec2(floor(g));
    for (int k = 0; k < 4; k++) {
      ivec2 o = ivec2(k & 1, k >> 1), t = at + o;
      if (any(lessThan(t, ivec2(0))) || any(greaterThanEqual(t, ivec2(${ROAD_CELLS})))) continue;
      vec4 r = texelFetch(tRoads, t, 0);
      float share = (o.x == 1 ? f.x : 1.0 - f.x) * (o.y == 1 ? f.y : 1.0 - f.y);
      sum.w += r.a * share;
      if (r.a > 0.97) parkAt += share;
      if (r.b <= 0.0) continue;
      float a = r.r * 3.14159265, wide = r.b * 25.5;
      vec2 dir = vec2(cos(a), sin(a));
      vec2 mid = (vec2(t) + 0.5 - ${ROAD_CELLS / 2}.0) * ${ROAD_CELL_M.toFixed(4)};
      float d = abs(dot(p - mid, vec2(-dir.y, dir.x)) - (r.g - 0.5) * 96.0);
      float cover = clamp((wide - d) / px + 0.5, 0.0, 1.0) * min(1.0, 2.0 * wide / px);
      sum.x = max(sum.x, cover);
      float along = dot(p, dir);
      if (wide > 4.0 && px < 0.6) sum.y = max(sum.y, clamp((0.14 - abs(d - (wide > 9.0 ? wide * 0.5 : 0.0))) / px + 0.5, 0.0, 1.0) * step(fract(along / 11.0), 0.45) * (1.0 - smoothstep(0.2, 0.6, px)));
      float lamp = (fract(along / 34.0) - 0.5) * 34.0;
      sum.z = max(sum.z, exp(-(lamp * lamp + d * d) / (70.0 + px * px * 2.0)));
    }
    return sum;
  }
`;
