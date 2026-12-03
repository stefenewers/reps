"""A fake maps provider ("Waymark"), in-process and offline: road distance and drive time between two points.

The real thing would be an HTTP API with quotas; this one uses the great-circle distance times a road factor, so the
numbers are stable and believable. Distances in kilometres (2 decimals), durations in whole minutes.
"""
from app.util import geo

ROAD_FACTOR = 1.25
AVG_SPEED_KMH = 28.0  # city driving, stops included


def road_distance_km(lat1: float, lng1: float, lat2: float, lng2: float) -> float:
    return round(geo.haversine_km(lat1, lng1, lat2, lng2) * ROAD_FACTOR, 2)


def drive_minutes(km: float) -> int:
    return max(1, round(km / AVG_SPEED_KMH * 60))


def route_matrix(points: list[tuple[float, float]]) -> list[list[float]]:
    """Pairwise road distances, as the real API's /matrix endpoint returns them."""
    return [[road_distance_km(*a, *b) for b in points] for a in points]
