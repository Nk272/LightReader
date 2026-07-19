from PIL import Image
from collections import Counter

img = Image.open('icons/icon128.png').convert('RGBA')
datas = img.getdata()
color_counts = Counter([item[:3] for item in datas])
print("Most common colors:", color_counts.most_common(5))
