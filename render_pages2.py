import pymupdf, os
pdf = r"report\Отчет_ПР3_Courier_Service_Чидлеев.pdf"
out = r"report\tmp\pages"
os.makedirs(out, exist_ok=True)
for f in os.listdir(out):
    os.remove(os.path.join(out, f))
doc = pymupdf.open(pdf)
for i, page in enumerate(doc):
    page.get_pixmap(dpi=100).save(os.path.join(out, f"p{i+1:02d}.png"))
print("pages", doc.page_count)
