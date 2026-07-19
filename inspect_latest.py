from PIL import Image
from collections import Counter

img = Image.open('icons/icon128.png').convert('RGBA')
datas = img.getdata()
color_counts = Counter([item for item in datas])
print("Most common colors:")
for color, count in color_counts.most_common(5):
    print(color, count)
