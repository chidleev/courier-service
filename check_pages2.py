from PIL import Image
import glob, numpy as np, os
for f in sorted(glob.glob("report/tmp/pages/p*.png")):
    a = np.array(Image.open(f).convert("L"))
    region = a[80:1040, 60:760]
    rows = np.where((region < 200).sum(axis=1) > 3)[0]
    if len(rows)==0:
        print(os.path.basename(f), "EMPTY"); continue
    bottom = rows[-1] + 80
    free = (1169 - 80 - bottom) / (1169 - 160)
    if free > 0.22:
        print(os.path.basename(f), f"free={free:.0%}")
