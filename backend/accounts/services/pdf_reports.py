"""ReportLab PDF generator for FitSphere admin reports."""

import io
from xml.sax.saxutils import escape

from reportlab.lib import colors
from reportlab.lib.pagesizes import A4, landscape
from reportlab.lib.styles import getSampleStyleSheet
from reportlab.lib.units import mm
from reportlab.platypus import Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle


def _safe_text(value):
    text = "" if value is None else str(value)
    return text.replace("₹", "INR ").encode("latin-1", "replace").decode("latin-1")


def build_report_pdf(title, subtitle, headers, rows):
    """Build a styled ReportLab PDF byte buffer from tabular report data."""
    buf = io.BytesIO()
    page_size = landscape(A4) if len(headers) >= 7 else A4
    doc = SimpleDocTemplate(
        buf,
        pagesize=page_size,
        leftMargin=12 * mm,
        rightMargin=12 * mm,
        topMargin=14 * mm,
        bottomMargin=14 * mm,
        title=_safe_text(title),
    )

    styles = getSampleStyleSheet()
    title_style = styles["Heading1"]
    title_style.textColor = colors.HexColor("#162623")
    title_style.fontSize = 16
    title_style.spaceAfter = 4

    subtitle_style = styles["Normal"]
    subtitle_style.textColor = colors.HexColor("#4c5e5a")
    subtitle_style.fontSize = 9.5
    subtitle_style.spaceAfter = 10

    cell_style = styles["Normal"]
    cell_style.fontSize = 8
    cell_style.leading = 10
    cell_style.textColor = colors.HexColor("#162623")

    header_style = styles["Normal"]
    header_style.fontSize = 8.5
    header_style.leading = 10
    header_style.textColor = colors.white

    story = [
        Paragraph(escape(_safe_text(title)), title_style),
        Paragraph(escape(_safe_text(subtitle)), subtitle_style),
        Spacer(1, 3 * mm),
    ]

    if not rows:
        story.append(Paragraph("No records found for this report filter.", styles["Normal"]))
    else:
        table_data = [
            [Paragraph(f"<b>{escape(_safe_text(h))}</b>", header_style) for h in headers]
        ]
        for row in rows[:1000]:
            table_data.append(
                [Paragraph(escape(_safe_text(cell)), cell_style) for cell in row]
            )

        avail_width = page_size[0] - (24 * mm)
        col_width = avail_width / max(len(headers), 1)
        table = Table(table_data, colWidths=[col_width] * len(headers), repeatRows=1)
        table.setStyle(
            TableStyle(
                [
                    ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#1d6e64")),
                    ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
                    ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, colors.HexColor("#f7faf9")]),
                    ("GRID", (0, 0), (-1, -1), 0.35, colors.HexColor("#d6e2de")),
                    ("VALIGN", (0, 0), (-1, -1), "TOP"),
                    ("TOPPADDING", (0, 0), (-1, -1), 5),
                    ("BOTTOMPADDING", (0, 0), (-1, -1), 5),
                    ("LEFTPADDING", (0, 0), (-1, -1), 5),
                    ("RIGHTPADDING", (0, 0), (-1, -1), 5),
                ]
            )
        )
        story.append(table)

    doc.build(story)
    return buf.getvalue()
