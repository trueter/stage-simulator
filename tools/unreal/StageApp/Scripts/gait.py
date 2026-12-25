"""How fast somebody walks in a recorded move. Without Unreal, so that test_gait.py can try it."""


def pace(feet, seconds):
    """Metres a second. feet: for every moment, evenly spread over the seconds, the place of each foot as (x, y, height) in metres, seen from the body.

    The lower foot stands on the ground, so it moves back under the body as fast as the body goes forward."""
    step, speeds = seconds / (len(feet) - 1), []
    for now, then in zip(feet, feet[1:]):
        a, b = min(zip(now, then), key=lambda foot: foot[0][2] + foot[1][2])
        speeds.append(((b[0] - a[0]) ** 2 + (b[1] - a[1]) ** 2) ** .5 / step)
    return sorted(speeds)[len(speeds) // 2]
