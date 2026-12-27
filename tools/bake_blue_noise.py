"""Bakes a tileable 128x128 blue-noise rank map (void-and-cluster) used to jitter cloud ray marching."""
import sys
import numpy as np

N = 128
SIGMA = 1.9


def main(out):
    ax = np.minimum(np.arange(N), N - np.arange(N))
    kernel = np.exp(-(ax[:, None] ** 2 + ax[None, :] ** 2) / (2 * SIGMA**2))
    rng = np.random.default_rng(7)

    def energy(mask):
        return np.real(np.fft.ifft2(np.fft.fft2(mask) * np.fft.fft2(kernel)))

    def shifted(y, x):
        return np.roll(np.roll(kernel, y, 0), x, 1)

    mask = np.zeros((N, N), bool)
    ones = N * N // 10
    mask.flat[rng.choice(N * N, ones, replace=False)] = True
    e = energy(mask)
    while True:  # relax the initial pattern until the tightest cluster is also the largest void
        c = np.unravel_index(np.argmax(np.where(mask, e, -np.inf)), mask.shape)
        mask[c] = False
        e -= shifted(*c)
        v = np.unravel_index(np.argmin(np.where(mask, np.inf, e)), mask.shape)
        mask[v] = True
        e += shifted(*v)
        if v == c:
            break

    rank = np.zeros((N, N), int)
    m, en = mask.copy(), e.copy()
    for r in range(ones - 1, -1, -1):
        c = np.unravel_index(np.argmax(np.where(m, en, -np.inf)), m.shape)
        m[c] = False
        en -= shifted(*c)
        rank[c] = r
    m, en = mask.copy(), e.copy()
    for r in range(ones, N * N):
        v = np.unravel_index(np.argmin(np.where(m, np.inf, en)), m.shape)
        m[v] = True
        en += shifted(*v)
        rank[v] = r
    (rank * 256 // (N * N)).astype(np.uint8).tofile(out)


if __name__ == "__main__":
    main(sys.argv[1])
