from reportlab.lib.pagesizes import A4
from reportlab.lib.units import mm
from reportlab.lib import colors
from reportlab.lib.styles import ParagraphStyle
from reportlab.lib.enums import TA_LEFT
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.platypus import Flowable
from reportlab.platypus import (BaseDocTemplate, PageTemplate, Frame, Paragraph, Spacer, Table,
                                TableStyle, KeepTogether, PageBreak)
import sys

OUT = sys.argv[1]
F = '/usr/share/fonts/truetype/dejavu/'
pdfmetrics.registerFont(TTFont('Sans', F + 'DejaVuSans.ttf'))
pdfmetrics.registerFont(TTFont('Sans-Bold', F + 'DejaVuSans-Bold.ttf'))
pdfmetrics.registerFont(TTFont('Mono', F + 'DejaVuSansMono.ttf'))
pdfmetrics.registerFontFamily('Sans', normal='Sans', bold='Sans-Bold', italic='Sans', boldItalic='Sans-Bold')

NAVY = colors.HexColor('#2B2E66'); NAVY_D = colors.HexColor('#0A0C47')
TEAL = colors.HexColor('#07B7A0'); TEAL_L = colors.HexColor('#E6F7F4')
PINK = colors.HexColor('#EE3E80'); PINK_L = colors.HexColor('#FDECF2')
LAV = colors.HexColor('#EEEEFC'); AMBER_L = colors.HexColor('#FFF6E0'); AMBER = colors.HexColor('#8A5A00')
GREY = colors.HexColor('#F2F2F2'); MUTED = colors.HexColor('#5E6183'); LINE = colors.HexColor('#D9DAEA')

LINK = 'https://super-duper-robot-6vwqxq5jww9x35pqw-8080.app.github.dev/semy-2030/'

body = ParagraphStyle('body', fontName='Sans', fontSize=10, leading=15, textColor=NAVY_D)
small = ParagraphStyle('small', parent=body, fontSize=8.5, leading=12, textColor=MUTED)
h1 = ParagraphStyle('h1', fontName='Sans-Bold', fontSize=15, leading=20, textColor=NAVY, spaceBefore=6, spaceAfter=8)
h2 = ParagraphStyle('h2', fontName='Sans-Bold', fontSize=11.5, leading=16, textColor=NAVY, spaceBefore=8, spaceAfter=4)
step_txt = ParagraphStyle('step', parent=body)
code = ParagraphStyle('code', fontName='Mono', fontSize=9.5, leading=13, textColor=NAVY_D)
cell = ParagraphStyle('cell', parent=body, fontSize=9.2, leading=13)
cellb = ParagraphStyle('cellb', parent=cell, fontName='Sans-Bold')

W = A4[0] - 36 * mm  # content width


def P(t, s=body): return Paragraph(t, s)


def codebox(text):
    t = Table([[Paragraph(text, code)]], colWidths=[W - 14 * mm])
    t.setStyle(TableStyle([('BACKGROUND', (0, 0), (-1, -1), GREY), ('BOX', (0, 0), (-1, -1), 0.6, LINE),
                           ('LEFTPADDING', (0, 0), (-1, -1), 8), ('TOPPADDING', (0, 0), (-1, -1), 6),
                           ('BOTTOMPADDING', (0, 0), (-1, -1), 6)]))
    return t


def callout(title, text, bg, fg):
    t = Table([[Paragraph('<b>%s</b>' % title, ParagraphStyle('ct', parent=body, textColor=fg))],
               [Paragraph(text, ParagraphStyle('cb', parent=body, textColor=fg))]], colWidths=[W])
    t.setStyle(TableStyle([('BACKGROUND', (0, 0), (-1, -1), bg), ('LEFTPADDING', (0, 0), (-1, -1), 10),
                           ('RIGHTPADDING', (0, 0), (-1, -1), 10), ('TOPPADDING', (0, 0), (0, 0), 8),
                           ('BOTTOMPADDING', (0, -1), (-1, -1), 8), ('TOPPADDING', (0, 1), (-1, -1), 2),
                           ('LINEBEFORE', (0, 0), (0, -1), 3, fg)]))
    return t


class Num(Flowable):
    """Navy circle with a white step number."""
    def __init__(self, n, d=7 * mm):
        super().__init__(); self.n, self.d = n, d
    def wrap(self, *a): return self.d, self.d
    def draw(self):
        c = self.canv; r = self.d / 2
        c.setFillColor(NAVY); c.circle(r, r, r, stroke=0, fill=1)
        c.setFillColor(colors.white); c.setFont('Sans-Bold', 10)
        c.drawCentredString(r, r - 3.6, str(self.n))


def steps(items, start=1):
    """items: list of (text, [extra flowables])"""
    out = []
    for i, it in enumerate(items, start):
        text, extra = (it if isinstance(it, tuple) else (it, []))
        num = Num(i)
        content = [Paragraph(text, step_txt)] + [Spacer(1, 4)] + extra if extra else [Paragraph(text, step_txt)]
        row = Table([[num, content]], colWidths=[11 * mm, W - 11 * mm])
        row.setStyle(TableStyle([('VALIGN', (0, 0), (-1, -1), 'TOP'), ('LEFTPADDING', (0, 0), (-1, -1), 0),
                                 ('TOPPADDING', (0, 0), (-1, -1), 2), ('BOTTOMPADDING', (0, 0), (-1, -1), 7)]))
        out.append(KeepTogether(row))
    return out


def header_footer(c, doc):
    c.saveState()
    c.setFillColor(NAVY); c.rect(0, A4[1] - 14 * mm, A4[0], 14 * mm, stroke=0, fill=1)
    c.setFillColor(colors.white); c.setFont('Sans-Bold', 9.5)
    c.drawString(18 * mm, A4[1] - 9 * mm, 'SEMY 2030 prototype · Restart & share guide')
    c.setFont('Sans', 8.5); c.drawRightString(A4[0] - 18 * mm, A4[1] - 9 * mm, 'Updated 2 December 2026')
    c.setFillColor(MUTED); c.setFont('Sans', 8)
    c.drawString(18 * mm, 10 * mm, 'Repository: ai-team-plsb/insken-bespoke · branch claude/affectionate-feynman-ixn7cw')
    c.drawRightString(A4[0] - 18 * mm, 10 * mm, 'Page %d' % doc.page)
    c.restoreState()


doc = BaseDocTemplate(OUT, pagesize=A4, leftMargin=18 * mm, rightMargin=18 * mm, topMargin=22 * mm, bottomMargin=18 * mm,
                      title='SEMY 2030 prototype – How to restart the server and share the link',
                      author='INSKEN bespoke team', subject='Restarting the GitHub Codespace that hosts the SEMY 2030 prototype')
doc.addPageTemplates([PageTemplate(id='p', frames=[Frame(doc.leftMargin, doc.bottomMargin, doc.width, doc.height, id='f')],
                                   onPage=header_footer)])
s = []

# ---------------------------------------------------------------- cover / summary
s.append(P('How to restart the SEMY 2030 server and share the link',
           ParagraphStyle('title', fontName='Sans-Bold', fontSize=20, leading=26, textColor=NAVY, spaceAfter=6)))
s.append(P('The SEMY 2030 prototype runs on <b>GitHub Codespaces</b>, a computer in the cloud. When the codespace stops, '
           'the link stops working. Follow this guide to start it again and make the link open for everyone.', body))
s.append(Spacer(1, 8))

link_tbl = Table([[P('<b>Current link to share</b>', cellb)],
                  [P('<font name="Mono" size="9">%s</font>' % LINK, cell)],
                  [P('This link stays the same every time <b>this same codespace</b> is restarted.', small)]],
                 colWidths=[W])
link_tbl.setStyle(TableStyle([('BACKGROUND', (0, 0), (-1, -1), LAV), ('LEFTPADDING', (0, 0), (-1, -1), 10),
                              ('TOPPADDING', (0, 0), (-1, -1), 4), ('BOTTOMPADDING', (0, -1), (-1, -1), 8),
                              ('TOPPADDING', (0, 0), (0, 0), 8), ('LINEBEFORE', (0, 0), (0, -1), 3, NAVY)]))
s.append(link_tbl)
s.append(Spacer(1, 10))

s.append(callout('Important: who can restart it',
                 'A codespace belongs to the GitHub account that created it. <b>Only that account can start it.</b> '
                 'To restart the shared link, sign in to github.com with the account that owns the codespace.<br/>'
                 'If you create <b>your own</b> codespace instead, it works the same way, but it gets a <b>different link</b>. '
                 'Send the new link to everyone after Part A.', PINK_L, colors.HexColor('#9B1D4C')))
s.append(Spacer(1, 10))

s.append(P('Quick checklist (every restart)', h2))
chk = [[P('☐', cell), P('Open <b>github.com/codespaces</b> and start the codespace', cell)],
       [P('☐', cell), P('Wait until the editor opens (about 1 minute)', cell)],
       [P('☐', cell), P('<b>Ports</b> tab: port <b>8080</b> is listed and set to <b>Public</b>', cell)],
       [P('☐', cell), P('Test the link in a private / incognito window', cell)],
       [P('☐', cell), P('Leave the codespace tab open while people are using the link', cell)]]
t = Table(chk, colWidths=[8 * mm, W - 8 * mm])
t.setStyle(TableStyle([('BOX', (0, 0), (-1, -1), 0.6, LINE), ('LINEBELOW', (0, 0), (-1, -2), 0.4, LINE),
                       ('VALIGN', (0, 0), (-1, -1), 'MIDDLE'), ('TOPPADDING', (0, 0), (-1, -1), 4),
                       ('BOTTOMPADDING', (0, 0), (-1, -1), 5)]))
s.append(t)

# ---------------------------------------------------------------- Part A
s.append(P('Part A — Restart the server (on a computer)', h1))
s += steps([
    'Open <b>https://github.com/codespaces</b> and sign in with the GitHub account that owns the codespace.',
    'Find the codespace for <b>insken-bespoke</b>. If it says <b>Stopped</b>, click its name to start it. '
    '(Or click <b>···</b> → <b>Open in browser</b>.)',
    'Wait until the code editor opens in your browser. The first start can take about a minute.',
    ('The server <b>starts by itself</b>. To check, click the <b>Ports</b> tab at the bottom of the editor '
     '(next to <b>Terminal</b>). You should see port <b>8080</b> labelled <b>SEMY 2030 prototype</b>.<br/>'
     'If port 8080 is not there, click the <b>Terminal</b> tab, type the line below and press <b>Enter</b>:',
     [codebox('bash .devcontainer/start-server.sh')]),
    'Make the link public: in the <b>Ports</b> tab, <b>right-click</b> port 8080 → <b>Port Visibility</b> → <b>Public</b>. '
    'Check this after every restart. If it shows <b>Private</b>, other people will only see a GitHub sign-in page.',
    'Copy the link: hover over the <b>Forwarded Address</b> of port 8080 and click the copy icon. '
    'Add <b>/semy-2030/</b> at the end to go straight to the agent.',
    'Test it: open the link in a <b>private / incognito window</b> (where you are not signed in to GitHub). '
    'If the SEMY 2030 page opens, everyone can use the link. Some visitors may first see a GitHub notice page; '
    'they just click <b>Continue</b>.',
])

# ---------------------------------------------------------------- Part B
s.append(P('Part B — Restart from a phone', h1))
s += steps([
    'Open <b>github.com/codespaces</b> in your phone\'s browser (Chrome or Safari) and sign in.',
    'Tap the codespace to start it and wait for the editor to load.',
    'The server starts by itself. To set the link to public, open the <b>Ports</b> tab, '
    '<b>long-press</b> port 8080 → <b>Port Visibility</b> → <b>Public</b>.',
    'If menus are hard to reach, use your browser\'s <b>Desktop site</b> option, or do this step later on a computer.',
])

# ---------------------------------------------------------------- Part C
s.append(P('Part C — One-time setup (only if the server never starts by itself)', h1))
s.append(P('The automatic start was added on 1 December 2026. A codespace created <b>before</b> that date needs updating once. '
           'This keeps the same codespace, so <b>the link does not change</b>:', body))
s.append(Spacer(1, 4))
s += steps([
    ('In the codespace, open the <b>Terminal</b> tab, type this and press <b>Enter</b>:', [codebox('git pull')]),
    'Press <b>Ctrl+Shift+P</b> (Mac: <b>Cmd+Shift+P</b>), type <b>Rebuild Container</b> and choose '
    '<b>Codespaces: Rebuild Container</b>. Wait for it to finish.',
    'From now on the server starts automatically every time. Continue with Part A, step 4.',
])
s.append(Spacer(1, 4))
s.append(P('<b>Creating a brand-new codespace</b> (new link): on github.com/ai-team-plsb/insken-bespoke, switch the branch to '
           '<b>claude/affectionate-feynman-ixn7cw</b>, click the green <b>Code</b> button → <b>Codespaces</b> → '
           '<b>Create codespace on claude/affectionate-feynman-ixn7cw</b>. Then follow Part A from step 3.', body))

# ---------------------------------------------------------------- Part D
s.append(P('Part D — Keeping it running, stopping it, and limits', h1))
lim = [
    [P('<b>Topic</b>', cellb), P('<b>What to know</b>', cellb)],
    [P('Auto stop', cell), P('The codespace stops after <b>30 minutes</b> with no activity in the editor. People using the link do '
                             '<b>not</b> count as activity. Before a demo, open the codespace and keep that tab open.', cell)],
    [P('Longer timeout', cell), P('Go to <b>github.com/settings/codespaces</b> → <b>Default idle timeout</b> and set up to '
                                  '<b>240 minutes</b>. It applies to codespaces started after the change.', cell)],
    [P('Stop it yourself', cell), P('<b>github.com/codespaces</b> → <b>···</b> next to the codespace → <b>Stop codespace</b>. '
                                    'This saves the free monthly hours. The link stops working until you start it again.', cell)],
    [P('Free hours', cell), P('Personal GitHub accounts get free Codespaces time each month (about <b>60 hours</b> on the standard '
                              '2-core machine). With the default $0 spending limit, nothing is charged; it simply stops '
                              'when the hours run out. Check usage at <b>github.com/settings/billing</b>.', cell)],
    [P('Do not delete', cell), P('Deleting the codespace deletes its link for good. A codespace that is <b>not used for about 30 days</b> '
                                 'may be deleted automatically, so open it at least once a month.', cell)],
]
t = Table(lim, colWidths=[32 * mm, W - 32 * mm])
t.setStyle(TableStyle([('BACKGROUND', (0, 0), (-1, 0), LAV), ('BOX', (0, 0), (-1, -1), 0.6, LINE),
                       ('LINEBELOW', (0, 0), (-1, -2), 0.4, LINE), ('VALIGN', (0, 0), (-1, -1), 'TOP'),
                       ('TOPPADDING', (0, 0), (-1, -1), 5), ('BOTTOMPADDING', (0, 0), (-1, -1), 6)]))
s.append(t)

# ---------------------------------------------------------------- Troubleshooting
s.append(P('Troubleshooting', h1))
tr = [
    [P('<b>What people see</b>', cellb), P('<b>Why</b>', cellb), P('<b>Fix</b>', cellb)],
    [P('A GitHub sign-in page', cell), P('Port 8080 is Private', cell), P('Ports tab → right-click 8080 → Port Visibility → <b>Public</b>', cell)],
    [P('"This site can\'t be reached", 502, or the page keeps loading', cell), P('The codespace is stopped, or the server is not running', cell),
     P('Start the codespace (Part A). If port 8080 is missing, run <font name="Mono">bash .devcontainer/start-server.sh</font>', cell)],
    [P('"Error 404 – File not found"', cell), P('The server was started from the wrong folder', cell),
     P('Run <font name="Mono">bash .devcontainer/start-server.sh</font>. It stops the wrong server and starts it from the right folder.', cell)],
    [P('"Address already in use" in the terminal', cell), P('The server is already running', cell), P('Nothing to fix: use the link', cell)],
    [P('Old text or old layout', cell), P('The browser is showing a saved copy', cell), P('Reload with <b>Ctrl+F5</b> (Mac: Cmd+Shift+R)', cell)],
    [P('The link is different', cell), P('A different codespace was started or created', cell), P('Send the new link to everyone', cell)],
    [P('"Continue" notice from GitHub', cell), P('Normal for public codespace links', cell), P('Click <b>Continue</b>', cell)],
]
t = Table(tr, colWidths=[W * 0.31, W * 0.29, W * 0.40], repeatRows=1)
t.setStyle(TableStyle([('BACKGROUND', (0, 0), (-1, 0), LAV), ('BOX', (0, 0), (-1, -1), 0.6, LINE),
                       ('LINEBELOW', (0, 0), (-1, -2), 0.4, LINE), ('VALIGN', (0, 0), (-1, -1), 'TOP'),
                       ('TOPPADDING', (0, 0), (-1, -1), 5), ('BOTTOMPADDING', (0, 0), (-1, -1), 6)]))
s.append(t)
s.append(Spacer(1, 12))
s.append(callout('Remember', 'This is a prototype that copies the look of semy.com.my. Share the link only with people who know '
                 'it is a prototype, and set port 8080 back to <b>Private</b> (or stop the codespace) after the demo.',
                 AMBER_L, AMBER))

doc.build(s)
print('written', OUT)
