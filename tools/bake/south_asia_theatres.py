"""The India vs Pakistan theatres: middle of each 64 km square, and how its land meets the game's water plane (120 m).

name: (latitude, longitude, height of the lowest ground above the water plane, or None where there is real sea)
"""
WATER_M = 120
THEATRES = {
    "poonch": (33.62, 74.05, 25),
    "sialkot": (32.612, 74.60, 12),
    "thar": (27.45, 70.17, 30),
    "sircreek": (23.52, 68.32, None),
    "kashmir": (33.98, 74.535, 25),
    "kargil": (34.56, 75.95, 25),
    "lahore": (31.60, 74.60, 12),
    "islamabad": (33.68, 73.18, 25),
    "delhi": (28.62, 77.15, 12),
    "mumbai": (18.95, 72.80, None),
    "karachi": (24.80, 67.10, None),
    "jhelum": (33.02, 73.97, 25),
    "sutlej": (29.93, 73.58, 12),
}
