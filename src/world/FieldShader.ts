/** Farm fields on level land, shared by the ground and by the bushes that grow along their edges. */
export const FIELDS_GLSL = /* glsl */ `
  float fieldHash(vec2 p) { p = mod(p, 1024.0); return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5453); }
  /** Which field this is (x, 0 to 1), metres to its edge (y), and metres across (z) the way it was ploughed. */
  vec3 fieldsAt(vec2 p) {
    // Whole blocks of fields lie at their own angle, with edges that are never quite straight.
    vec2 block = floor(p / 1130.0 + 0.35 * sin(p.yx / 870.0));
    float turn = fieldHash(block) * 1.5708, c = cos(turn), s = sin(turn);
    vec2 q = vec2(c * p.x + s * p.y, c * p.y - s * p.x) + 3.0 * sin(p.yx / 57.0);
    vec2 size = mix(vec2(46.0, 95.0), vec2(80.0, 170.0), fieldHash(block + 9.0));
    float row = floor(q.x / size.x);
    q.y += fieldHash(vec2(row, block.x + 3.0)) * size.y;
    vec2 id = vec2(row, floor(q.y / size.y)), f = fract(q / size) * size;
    vec2 e = min(f, size - f);
    float which = fieldHash(id + block * 31.0);
    return vec3(which, min(e.x, e.y), which > 0.3 ? q.x : q.y);
  }
`;
