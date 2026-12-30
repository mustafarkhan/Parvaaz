import { fetchGround, GroundRequest } from './RealTerrain';

/** Shapes the measured ground away from the game itself, which would stand still for two seconds. */
self.onmessage = (e: MessageEvent<GroundRequest>): void => {
  fetchGround(e.data).then(
    (ground) => (self as unknown as Worker).postMessage({ ground }, [ground.heights.buffer, ground.normals.buffer]),
    (err) => self.postMessage({ error: String(err) })
  );
};
