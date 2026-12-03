import cv2
import numpy as np

orb = cv2.ORB_create(nfeatures=1500)  # finds distinctive dots and corners in an image
bf = cv2.BFMatcher(cv2.NORM_HAMMING)  # compares those dots and corners

# Returns a match percentage (0 to 100) between the real pack design and the photo
def match_score(ref_path: str, photo_bytes: bytes) -> float:
    ref = cv2.imread(ref_path, cv2.IMREAD_GRAYSCALE)
    if ref is None:
        raise FileNotFoundError(f"Reference image missing: {ref_path}")

    img = cv2.imdecode(np.frombuffer(photo_bytes, np.uint8), cv2.IMREAD_GRAYSCALE)
    if img is None:
        raise ValueError("Unreadable photo")

    # Make both images the same width and even out the lighting
    img = cv2.resize(img, (800, int(img.shape[0] * 800 / img.shape[1])))
    clahe = cv2.createCLAHE(clipLimit=2.0, tileGridSize=(8, 8))
    ref, img = clahe.apply(ref), clahe.apply(img)

    kp1, d1 = orb.detectAndCompute(ref, None)
    kp2, d2 = orb.detectAndCompute(img, None)
    if d1 is None or d2 is None or min(len(kp1), len(kp2)) < 10:
        return 0.0

    # Keep only the matches that are clearly better than the alternatives
    pairs = bf.knnMatch(d1, d2, k=2)
    good = [p[0] for p in pairs if len(p) == 2 and p[0].distance < 0.75 * p[1].distance]
    if len(good) < 8:
        return 0.0

    # Check that the matches line up as one flat picture (same design, maybe rotated or shifted)
    src = np.float32([kp1[m.queryIdx].pt for m in good]).reshape(-1, 1, 2)
    dst = np.float32([kp2[m.trainIdx].pt for m in good]).reshape(-1, 1, 2)
    _, mask = cv2.findHomography(src, dst, cv2.RANSAC, 5.0)
    inliers = int(mask.sum()) if mask is not None else 0

    return round(100.0 * inliers / min(len(kp1), len(kp2)), 1)