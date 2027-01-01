"""Builds european-it-services-model.xlsx. Every input below is public; sources are on the Sources sheet.
Usage: python build_model.py OUTPUT.xlsx   (then recalculate in Excel or LibreOffice)"""
import sys
from openpyxl import Workbook
from openpyxl.styles import Font, PatternFill, Alignment, Border, Side
from openpyxl.chart import LineChart, Reference
from openpyxl.worksheet.datavalidation import DataValidation

OUT = sys.argv[1] if len(sys.argv) > 1 else "european-it-services-model.xlsx"
wb = Workbook(); wb.remove(wb.active)
NAVY = "14263F"
F = lambda **k: Font(name="Arial", size=k.pop("size", 10), **k)
BLUE, GREEN = "0000FF", "008000"
YEL, HEAD, LIGHT = (PatternFill("solid", fgColor=c) for c in ("FFFF00", NAVY, "EEF1F5"))
BN, PC, INT, X2 = '#,##0.0;(#,##0.0);-', '0.0%;(0.0%);-', '#,##0;(#,##0);-', '0.00'

def sheet(name, title, note, widths):
    ws = wb.create_sheet(name); ws.sheet_view.showGridLines = False
    ws["A1"] = title; ws["A1"].font = F(size=14, bold=True, color=NAVY)
    ws["A2"] = note; ws["A2"].font = F(italic=True, color="5D6673")
    for i, w in enumerate(widths): ws.column_dimensions[chr(65 + i)].width = w
    return ws

def put(ws, ref, v, fmt=None, bold=False, key=False, wrap=False):
    c = ws[ref]; c.value = v
    col = "000000"
    if isinstance(v, (int, float)): col = BLUE
    elif isinstance(v, str) and v.startswith("=") and "!" in v: col = GREEN
    c.font = F(bold=bold, color=col)
    if fmt: c.number_format = fmt
    if key: c.fill = YEL
    text = isinstance(v, str) and not v.startswith("=")
    if wrap or (text and ref[0] != "A"):
        c.alignment = Alignment(wrap_text=wrap, vertical="center" if wrap else None, indent=1 if ref[0] != "A" else 0)
    else: c.alignment = Alignment(vertical="center")
    return c

def head(ws, row, vals, start=1):
    for i, v in enumerate(vals):
        c = ws.cell(row, start + i, v); c.font = F(bold=True, color="FFFFFF"); c.fill = HEAD
        c.alignment = Alignment(wrap_text=True, vertical="center", horizontal="left" if i == 0 or len(str(v)) > 30 or v in ("Source","Link","Why","How","Note","Counted","Left out","Source and note","What is measured","Quality","Industries served") else "right")

def sub(ws, row, text): ws.cell(row, 1, text).font = F(bold=True, size=11, color=NAVY)

# ------------------------------------------------------------------ sources
SRC = [
 ("S1","Eurostat, use table at basic prices (naio_10_cp1610), product J62_63, EU27, 2010-2024. Updated 22 Dec 2026","https://ec.europa.eu/eurostat/databrowser/view/naio_10_cp1610/default/table"),
 ("S2","Eurostat, enterprise statistics by size class (sbs_sc_ovw), J62, 2024. Updated 30 Sep 2026","https://ec.europa.eu/eurostat/databrowser/view/sbs_sc_ovw/default/table"),
 ("S3","Eurostat, enterprise statistics by detailed activity (sbs_ovw_act), J62.01-J62.03, 2024","https://ec.europa.eu/eurostat/databrowser/view/sbs_ovw_act/default/table"),
 ("S4","Eurostat, real GDP growth (nama_10_gdp), EU27. Updated 23 Dec 2026","https://ec.europa.eu/eurostat/databrowser/view/nama_10_gdp/default/table"),
 ("S5","Eurostat, service producer prices (sts_sepp_a), J62, EU27, 2021=100. Updated 17 Dec 2026. Values before 2021 are imputed by Eurostat","https://ec.europa.eu/eurostat/databrowser/view/sts_sepp_a/default/table"),
 ("S6","Eurostat, annual average exchange rates (ert_bil_eur_a)","https://ec.europa.eu/eurostat/databrowser/view/ert_bil_eur_a/default/table"),
 ("S7","UK Office for National Statistics, input-output supply and use tables, 2010-2024","https://www.ons.gov.uk/economy/nationalaccounts/supplyandusetables/datasets/inputoutputsupplyandusetables"),
 ("S8","Eurostat, use table at purchasers' prices (naio_10_cp16), Germany and Norway","https://ec.europa.eu/eurostat/databrowser/view/naio_10_cp16/default/table"),
 ("S9","European Commission, Autumn 2026 Economic Forecast, 17 Nov 2026","https://commission.europa.eu/news-and-media/news/autumn-2026-economic-forecast-continued-growth-amid-higher-inflation-2026-11-17_en"),
 ("S10","Eurostat, service turnover index (sts_setu_a), J62, EU27, calendar adjusted","https://ec.europa.eu/eurostat/databrowser/view/sts_setu_a/default/table"),
 ("E16","European Commission, Autumn 2016 Economic Forecast","https://economy-finance.ec.europa.eu/economic-forecast-and-surveys/economic-forecasts/autumn-2016-economic-forecast_en"),
 ("E17","European Commission, Autumn 2017 Economic Forecast","https://economy-finance.ec.europa.eu/economic-forecast-and-surveys/economic-forecasts/autumn-2017-economic-forecast_en"),
 ("E18","European Commission, Autumn 2018 Economic Forecast (EU27 figures)","https://ec.europa.eu/commission/presscorner/detail/en/ip_18_6254"),
 ("E19","European Commission, Autumn 2019 Economic Forecast","https://www.eeas.europa.eu/delegations/japan/autumn-2019-economic-forecast-challenging-road-ahead_en"),
 ("E20","European Commission, Autumn 2020 Economic Forecast","https://ec.europa.eu/commission/presscorner/api/files/document/print/en/ip_20_2021/IP_20_2021_EN.pdf"),
 ("E21","European Commission, Autumn 2021 Economic Forecast","https://economy-finance.ec.europa.eu/economic-forecast-and-surveys/economic-forecasts/autumn-2021-economic-forecast-recovery-expansion-amid-headwinds_en"),
 ("E22","European Commission, Autumn 2022 Economic Forecast","https://economy-finance.ec.europa.eu/economic-forecast-and-surveys/economic-forecasts/autumn-2022-economic-forecast-eu-economy-turning-point_en"),
 ("E23","European Commission, Autumn 2023 Economic Forecast","https://economy-finance.ec.europa.eu/economic-forecast-and-surveys/economic-forecasts/autumn-2023-economic-forecast-modest-recovery-ahead-after-challenging-year_en"),
 ("G1","Gartner Press Release, 'Gartner Forecasts IT Spending in Europe to Record 9% Growth in 2024', 9 Nov 2023","https://www.gartner.com/en/newsroom/press-releases/2023-11-09-gartner-forecasts-it-spending-in-europe-to-record-9-percent-growth-in-2024"),
 ("G2","Gartner Press Release, 'Gartner Forecasts IT Spending in Europe to Grow 8.7% in 2025', 7 Nov 2024","https://www.gartner.com/en/newsroom/press-releases/2024-11-07-gartner-forecasts--it-sending-in-europe-to-grow-9-percent-in-2025"),
 ("G3","Gartner Press Release, 'Gartner Forecasts IT Spending in Europe to Grow 11% in 2026', Nov 2025","https://www.gartner.com/en/newsroom/press-releases/gartner-forecasts-information-information-spending-in-europe-to-grow-11-percent-in-2026"),
 ("G4","Gartner Press Release, 'Gartner Forecasts IT Spending in Europe to Grow 9.9% in 2027', 24 Nov 2026","https://www.gartner.com/en/newsroom/press-releases/2026-11-24-gartner-forecasts-information-technology-spending-in-europe-to-grow-9-9-percent-in-2027"),
]
# ---- suppliers: name, currency, prior FY value, latest FY value, unit label, FY end, weight of latest FY in CY2025,
#      Europe share, in-scope share, stated constant-currency/organic growth of Europe (or group), quality, url, note
SUP = [
 ("Accenture","USD",24640,26960,"EMEA revenue","Aug 2026",1/3,.93,.85,.04,"Reported, adjusted","https://newsroom.accenture.com/content/4q-full-fy26-earnings/accenture-reports-fourth-quarter-and-full-year-fiscal-2026-results.pdf","EMEA includes Middle East and Africa (7% assumed). 15% assumed to be business process outsourcing and non-IT consulting"),
 ("Capgemini","EUR",13979,14035,"UK & Ireland + France + Rest of Europe","Dec 2025",1,1,.90,None,"Reported, adjusted","https://www.capgemini.com/us-en/news/press-releases/full-year-2025-results/","2024 derived from stated growth rates. 10% assumed to be engineering and process outsourcing"),
 ("TCS","USD","=30179*0.311","=30017*0.328","UK 17.4% + Continental Europe 15.4% of revenue","Mar 2026",.75,1,1,None,"Reported share","https://www.tcs.com/who-we-are/newsroom/press-release/tcs-financial-results-q4-fy-2026","Prior year: 16.8% + 14.3% of USD 30,179m"),
 ("Infosys","USD",5750,6480,"Europe revenue","Mar 2026",.75,1,1,None,"Secondary source","https://bullfincher.io/companies/infosys-limited/revenue-by-geography","Europe share 32.15% of FY2026 revenue; consistent with the quarterly 32.6% in the company fact sheet"),
 ("Kyndryl","USD","=5206*0.65+3617*0.35","=5399*0.65+3625*0.35","Principal and Strategic Markets","Mar 2026",.75,1,1,None,"Estimate","https://www.kyndryl.com/us/en/about-us/news/2026/05/annual-and-fourth-quarter-2026-earnings-results","Europe is not disclosed. Assumed 65% of Principal Markets and 35% of Strategic Markets"),
 ("DXC Technology","USD",5950,6110,"UK + Other Europe","Mar 2026",.75,1,1,None,"Secondary source","https://businessquant.com/stocks/dxc/revenue-breakdown/","Rounded figures taken from company filings by the data provider"),
 ("CGI","CAD",8193.4,8965.2,"Five European segments incl. UK & Australia","Sep 2026",.25,.97,1,None,"Reported, adjusted","https://www.stocktitan.net/sec-filings/GIB/6-k-cgi-inc-current-report-foreign-issuer-374fa28a642e.html","3% removed for Australia (assumed)"),
 ("IBM Consulting","USD","=20692*19429/62753","=21055*22189/67535","Consulting revenue x EMEA share of group","Dec 2025",1,.90,1,None,"Estimate","https://newsroom.ibm.com/2026-01-28-IBM-RELEASES-FOURTH-QUARTER-RESULTS","Consulting is not split by region. IBM's total EMEA share is applied, less 10% for Middle East and Africa. EMEA figures: 2025 annual report"),
 ("Sopra Steria","EUR","=5776.8-327.8","=5648.0-337.6","Group excl. Solutions","Dec 2025",1,1,1,-.022,"Reported","https://www.businesswire.com/news/home/20260225261586/en/Sopra-Steria-Group-2025-Results","Solutions (software) removed"),
 ("NTT DATA","JPY","=1102000/1.073",1102000,"EMEAL segment","Mar 2026",.75,.80,1,None,"Estimate","https://cloud.watch.impress.co.jp/docs/news/2107333.html","EMEAL includes Latin America; 80% assumed to be Europe. Prior year derived from stated growth of 7.3%"),
 ("Atos","EUR",5231,4573,"Germany/Austria/CEE, UK&I, France, Benelux/Nordics","Dec 2025",1,1,1,None,"Reported","https://www.atosgroup.com/sites/default/files/2026-03/PR%20-%20Atos%20Group%20-%20FY%2025%20Results_1.pdf","Eviden and International Markets left out. 2024 restated by the company at constant scope and exchange rates"),
 ("Cognizant","USD",3760,4012,"Europe revenue","Dec 2025",1,1,1,.029,"Reported","https://news.cognizant.com/2026-02-04-Cognizant-Reports-Fourth-Quarter-and-Full-Year-2025-Results","2024 derived from stated growth of 6.7%"),
 ("Orange Business","EUR",3785,3698,"IT and integration services","Dec 2025",1,1,1,None,"Secondary source","https://telecomlead.com/telecom-services/orange-revenue-arpu-subscribers-capex-and-opex-trends-in-2025-124642","Telecoms revenue left out. 2024 derived from stated decline of 2.3%. Includes some revenue outside Europe"),
 ("T-Systems","EUR",3377,3444,"External revenue, Systems Solutions","Dec 2025",1,1,1,None,"Reported","https://report.telekom.com/annual-report-2025/management-report/development-of-business-in-the-operating-segments/systems-solutions.html","Sales to Deutsche Telekom itself left out"),
 ("HCLTech","USD","=13840*0.266","=14664*0.278","Europe share x group revenue","Mar 2026",.75,1,.90,.045,"Reported share, adjusted","https://nsearchives.nseindia.com/corporate/HCLTECH_21042026180629_InvestorRelease.pdf","Europe share applies to services; 10% of group revenue assumed to be software products"),
 ("Wipro","USD","=10511.5*0.271","=10478.1*0.265","Europe share of IT services","Mar 2026",.75,1,1,None,"Reported share","https://www.marketscreener.com/news/wipro-quarterly-results-2025-2026-q4-analyst-datasheet-ce7e50dddf8df623","27.1% and 26.5% of IT services revenue"),
 ("Indra (Minsait)","EUR",2982,3129,"Minsait revenue","Dec 2025",1,.65,1,None,"Estimate","https://www.indragroup.com/cms-content/2026/02/260225-PR-Indra-Group-Results-2025-1.pdf","Minsait is not split by region; 65% assumed Europe (the whole group is 73%)"),
 ("EPAM","USD",1860,2290,"Europe segment","Dec 2025",1,1,1,None,"Secondary source","https://businessquant.com/stocks/epam/revenue-breakdown/","Includes acquired businesses, so growth is not organic"),
 ("Reply","EUR",2300.5,2483.6,"Group revenue","Dec 2025",1,.90,1,None,"Reported, adjusted","https://www.reply.com/en/newsroom/financial-news/the-board-of-directors-approved-the-draft-financial-statements-for-the-year-2025","10% assumed outside Europe"),
 ("Tieto","EUR",1879.5,1852.3,"Continuing operations","Dec 2025",1,1,1,None,"Reported","https://www.inderes.dk/en/releases/tietos-interim-report-42025-strong-profitability-execution-of-new-strategic-priorities-progressing","Includes own software products that are not split out"),
 ("Computacenter","GBP","=452.8+752.1+228.6","=478.3+765.2+228.5","Services: UK + Germany + Western Europe","Dec 2025",1,1,1,None,"Reported","https://www.lse.co.uk/rns/final-results-2025-aeig661tz230j89.html","Technology sourcing (resale) left out"),
 ("Bechtle","EUR",1491.3,1571.6,"IT service revenue","Dec 2025",1,1,1,None,"Reported","https://reports.bechtle.com/annual-report/2025/consolidated-financial-statements/notes/further-explanatory-notes-on-the-income-statement/revenue.html","IT trading left out"),
 ("Tech Mahindra","USD","=6264*0.241","=6385*0.2575","Europe share of revenue","Mar 2026",.75,1,.84,None,"Secondary source","https://dsijpub.s3.ap-south-1.amazonaws.com/productAttachment/BrokerRecommendation/TECHM-20260422-MOSL-RU-PG012.pdf","Average of quarterly shares. 16% of revenue is process outsourcing (company results)"),
 ("adesso","EUR",1290,1470,"Group revenue","Dec 2025",1,1,1,.14,"Reported","https://www.adesso.de/en/news/presse/profitable-growth-adesso-increases-revenue-and-margins-in-2025.jsp","Almost entirely Europe"),
 ("Netcompany","DKK",6540,7894,"Group revenue","Dec 2025",1,1,1,.079,"Derived","https://www.inderes.dk/en/releases/netcompany-interim-report-for-the-12-months-ended-31-december-2025-and-annual-report-2025","Derived from organic revenue of DKK 7,044.1m (+7.7%) and total growth of 20.7%"),
 ("LTIMindtree","USD","=4493*0.1405","=4763*0.149","Europe share of revenue","Mar 2026",.75,1,1,None,"Secondary source","https://barodaetrade.com/Reports/LTIMindtree-Q4FY26ResultReview24Apr26-Research.pdf","Average of quarterly shares"),
]
# ------------------------------------------------------------------ raw data
YRS = list(range(2010, 2025))
EUT = [232417.77,251695.3,266908.25,289287.07,290961.43,315498.4,327636.65,354439.45,397189.67,428316.1,455074.3,534964.1,606986.69,668262.55,708434.27]
EUO = [65955.64,72749.72,79520.63,91322.6,88894.85,103208.96,107100.55,119698.6,138584.15,151722.82,162290.55,192567.82,220240.5,254157.68,274236.94]
UKT = [36195,38544,39655,41610,45256,47776,49705,54008,58059,62523,65047,73999,85338,93328,98132]
UKO = [6951,7205,7845,7747,10266,11156,11278,13233,15139,16416,18116,23106,28429,34139,34158]
GDP = [2.1,1.9,-.8,0,1.6,2.4,2,2.9,2.1,1.9,-5.5,6.4,3.6,.4,1.4,1.4]
PPI = [91.9,92.2,92.9,93.1,93.5,93.9,94.2,95.1,96.5,97.6,99.1,100,102.2,106.1,109.8,112.6]
TOI = [46.8,50.2,52.7,55.2,58,65.9,68.5,72.2,79.5,86.1,88.5,100,115.8,127.4,134.9,145.5]

SM = sheet("Summary","European IT services: market size and growth model","First version, 1 January 2027. Public data only. All figures in EUR billion unless stated.",[46,14,14,14,14,14,14,14,14])
SC = sheet("Scope","What is counted","Most differences between published market figures come from scope, so it is fixed here first.",[26,60,60])
A = sheet("Assumptions","Assumptions","Blue = typed input. Yellow = judgement with no direct public source: change these first.",[58,13,13,13,13,70])
SZ = sheet("Market size","Market size 2024, from both sides","Two routes to the same number. The gap between them is a measure of how uncertain it is.",[62,15,15,15,15,60])
IN = sheet("Buyer industries","Who buys: spending by industry and country","EU27 purchases of computer services by industry (2024), and by country (2022, the last year with most countries).",[40,16,16,18,18,50])
SU = sheet("Suppliers","Supplier revenue in Europe","26 suppliers, aligned to calendar 2025 and converted to EUR.",[20,8,13,13,34,10,10,10,10,13,12,12,22,16,50])
FC = sheet("Forecast","Forecast to 2030","Growth = price change x volume growth. Volume growth = underlying trend + GDP sensitivity x GDP growth.",[50]+[11]*17)
BT = sheet("Backtest","Backtest: would this have worked?","At each starting year the equation is fitted only on years up to then, with the Commission's GDP forecast of that autumn.",[14]+[13]*14)
CO = sheet("Company view","One company against the market","Choose a company, then set 1 or 0 for the countries and industries it serves.",[44,15,15,15,15,15,15,15,15])
BM = sheet("Benchmark","Comparison with Gartner","Gartner figures are quoted from its press releases and are not used anywhere in the model.",[34,16,16,16,16,16,60])
DT = sheet("Data","Official statistics used","Typed from the sources named in row 4.",[9]+[17]*12)
SO = sheet("Sources","Sources","Every typed number points to one of these. Supplier sources are on the Suppliers sheet.",[8,100,110])

# Sources
head(SO,4,["Ref","Source","Link"])
for i,(r,t,u) in enumerate(SRC,5):
    put(SO,f"A{i}",r); put(SO,f"B{i}",t); c=put(SO,f"C{i}",u); c.hyperlink=u; c.font=F(color="0563C1",underline="single")
n=5+len(SRC)+1
put(SO,f"A{n}","Eurostat data: © European Union, reuse allowed with acknowledgement. ONS data: Open Government Licence v3.0. Eurostat and ONS are not responsible for the calculations here.")

# Scope
head(SC,4,["Question","Counted","Left out"])
for i,r in enumerate([
 ("Services","IT consulting, systems integration, custom software and application work, managed application and infrastructure services","Packaged software and SaaS, public cloud infrastructure, hardware and resale, telecoms, business process outsourcing, information services such as web portals"),
 ("Countries","EU27, United Kingdom, Switzerland, Norway","Other European countries, Middle East, Africa"),
 ("Customers","Businesses and public bodies outside the IT services industry","Households; sales from one IT services firm to another, so subcontracting is counted once"),
 ("In-house IT","-","Own IT staff and software a company builds for itself; services from a group's own IT subsidiary"),
 ("Value","Spending excluding VAT, current prices, EUR. Foreign currency at the average rate of the year named","-"),
 ("Known weak points","Ireland is left out of the supplier side: EUR 182bn of turnover there is mostly multinationals' global sales booked in Ireland","Large private suppliers such as Deloitte, and Fujitsu, are in the market total but not in the named list")],5):
    for j,v in enumerate(r): put(SC,f"{'ABC'[j]}{i}",v,wrap=True,bold=(j==0))

# Data
head(DT,4,["Year","EU: all industries' purchases of J62-63, EUR m (S1)","EU: of which by J62-63 itself, EUR m (S1)","UK: all industries' purchases of J62, GBP m (S7)","UK: of which by J62 and J63, GBP m (S7)","External purchases, EUR m, UK at 2024 rate","Growth","EU real GDP growth (S4)","Producer price index J62 (S5)","Price change","Volume growth","Turnover index J62 (S10)"])
DT.row_dimensions[4].height=70
for i,y in enumerate(YRS+[2025]):
    r=5+i; put(DT,f"A{r}",str(y))
    if y<2025:
        put(DT,f"B{r}",EUT[i],INT);put(DT,f"C{r}",EUO[i],INT);put(DT,f"D{r}",UKT[i],INT);put(DT,f"E{r}",UKO[i],INT)
        put(DT,f"F{r}",f"=B{r}-C{r}+(D{r}-E{r})/Assumptions!$B$9",INT)
        if i: put(DT,f"G{r}",f"=F{r}/F{r-1}-1",PC); put(DT,f"K{r}",f"=(1+G{r})/(1+J{r})-1",PC)
    put(DT,f"H{r}",GDP[i]/100,PC);put(DT,f"I{r}",PPI[i],BN);put(DT,f"L{r}",TOI[i],BN)
    if i: put(DT,f"J{r}",f"=I{r}/I{r-1}-1",PC)
Y=lambda y:5+y-2010   # Data row of a year

# Assumptions
head(A,5,["Exchange rates (units per EUR, annual average)","2024","2025","","","Source"])
for i,(c,a,b) in enumerate([("USD",1.0824,1.13),("CAD",1.4821,1.5787),("JPY",163.85,169.04),("GBP",.84662,.85679),("DKK",7.4589,7.4634),("EUR",1,1)],6):
    put(A,f"A{i}",c);put(A,f"B{i}",a,'0.0000');put(A,f"C{i}",b,'0.0000');put(A,f"F{i}","S6")
# GBP is row 9
head(A,13,["Market size judgements","Low","Base","High","","Why"])
J=[("Information services in EU purchases of J62-63",.30,.20,.10,"Eurostat does not split J62 from J63 here. In the UK, the only place where both are published, J63 is 33% of external purchases (S7)"),
 ("Custom work within 'computer programming' (J62.01)",.30,.50,.70,"J62.01 mixes custom development (counted) and software products (not counted). No public split found"),
 ("Captive IT companies and intra-group charges",.25,.15,.05,"Official statistics count a bank's own IT subsidiary as an IT services firm. No public total found"),
 ("Bought-in custom projects within software investment",.10,.20,.30,"Investment figures mix own development, licences and bought-in projects. No public split found"),
 ("Supplier sales outside Europe, net of imports",.15,.10,.05,"UK net exports were 11% of J62 output in 2024 (S7: exports 27,416 less imports 9,815, over output 161,722)"),
 ("Weight of the buyer side in the final number",.5,.5,.5,"Neither side is clearly better, so equal weight")]
for i,(n_,l,b,h,w) in enumerate(J,14):
    put(A,f"A{i}",n_);[put(A,f"{c}{i}",v,PC,key=True) for c,v in zip("BCD",(l,b,h))];put(A,f"F{i}",w,wrap=True)
head(A,22,["Forecast assumptions","Low","Base","High","","Why"])
put(A,"A23","Underlying volume trend per year, before GDP effect")
put(A,"B23",f"=AVERAGE(Data!K{Y(2023)}-Forecast!$B$7*Data!H{Y(2023)},Data!K{Y(2024)}-Forecast!$B$7*Data!H{Y(2024)})",PC)
put(A,"C23","=AVERAGE(B23,D23)",PC);put(A,"D23","=Forecast!$B$6",PC)
put(A,"F23","High: average trend 2011-2024 from the fitted equation. Low: trend of the two weakest recent years, 2023-2024. Base: midpoint (judgement)",wrap=True)
put(A,"A24","AI effect on prices and effort per year, from 2026");[put(A,f"{c}24",v,PC,key=True) for c,v in zip("BCD",(-.02,-.01,0))];put(A,"F24","Judgement. AI makes delivery cheaper, and customers ask for part of the saving. No reliable public measurement yet",wrap=True)
head(A,26,["By year","2025","2026","2027","2028","Source"])
for c in "ABCDEFGH": pass
put(A,"A27","EU real GDP growth");put(A,"B27",f"=Data!H{Y(2025)}",PC)
for c,v in zip("CDE",(.014,.014,.015)):put(A,f"{c}27",v,PC)
put(A,"F27","2025 S4; 2026-2028 S9")
put(A,"A28","Price change, IT services");put(A,"B28",f"=Data!J{Y(2025)}",PC)
for c,v in zip("CDE",(.026,.026,.022)):put(A,f"{c}28",v,PC,key=True)
put(A,"F28","2025 S5. Later years: judgement, close to 2025 and easing with EU inflation (3.3%, 3.2% and 2.3% in S9)",wrap=True)
head(A,30,["2029 and 2030 (beyond the Commission's horizon)","Value","","","","Why"])
put(A,"A31","EU real GDP growth");put(A,"B31",.014,PC,key=True);put(A,"F31","Judgement: kept near the 2026-2028 average")
put(A,"A32","Price change, IT services");put(A,"B32",.02,PC,key=True);put(A,"F32","Judgement: in line with the ECB's 2% inflation target")
for r in list(range(14,20))+[23,24,28]: A.row_dimensions[r].height=40
head(A,34,["Scenario used in Summary and Company view","Choice"])
put(A,"A35","Type Low, Base or High");put(A,"B35","Base",key=True);A["B35"].font=F(bold=True,color=BLUE)
dv=DataValidation(type="list",formula1='"Low,Base,High"',allow_blank=False);A.add_data_validation(dv);dv.add("B35")
put(A,"A36","Column number");put(A,"B36",'=MATCH(B35,B22:D22,0)','0')

# Market size
head(SZ,4,["Shares from official statistics","Value","","","","Source"])
rows=[("J62 turnover EU27, EUR m",940000,INT,"S2, rounded by Eurostat"),("J62 turnover Ireland, EUR m",182386.39,INT,"S2"),
 ("J62.01 programming EU27, EUR m",370276.41,INT,"S3"),("J62.01 programming Ireland, EUR m",27880.47,INT,"S3")]
for i,(a,b,f,s) in enumerate(rows,5): put(SZ,f"A{i}",a);put(SZ,f"B{i}",b,f);put(SZ,f"F{i}",s)
put(SZ,"A9","Programming share of J62, EU without Ireland");put(SZ,"B9","=(B7-B8)/(B5-B6)",PC);put(SZ,"F9","Calculated. The rest is consultancy, facilities management and other IT services")
put(SZ,"A10","J62 turnover Switzerland, EUR m");put(SZ,"B10",54046.89,INT);put(SZ,"F10","S2, estimated by Eurostat")
put(SZ,"A11","J62 turnover Norway, EUR m");put(SZ,"B11",18703.22,INT);put(SZ,"F11","S2")
put(SZ,"A12","J62 output United Kingdom, GBP m");put(SZ,"B12",161722,INT);put(SZ,"F12","S7")
put(SZ,"A13","EU software and IT investment, product J62-63, EUR m");put(SZ,"B13",303511.37,INT);put(SZ,"F13","S1, gross fixed capital formation")
put(SZ,"A14","UK software and IT investment, product J62, GBP m");put(SZ,"B14",55361,INT);put(SZ,"F14","S7, gross fixed capital formation")
put(SZ,"A15","Total uses of J62-63 in the EU, EUR m");put(SZ,"B15",1293296.11,INT);put(SZ,"F15","S1")
put(SZ,"A16","Norway: purchases of J62-63 outside the industry, 2023, EUR m");put(SZ,"B16","=13629.46-3120.66",INT);SZ["B16"].font=F(color=BLUE);put(SZ,"F16","S8: 13,629 less 3,121")
head(SZ,18,["Buyer side (EUR bn, 2024)","Low","Base","High","","How"])
B=[("EU: bought by other industries, without information services","=(Data!$B${r}-Data!$C${r})/1000*(1-Assumptions!{c}14)".replace("{r}",str(Y(2024))),"Official use table less purchases by the IT industry itself"),
 ("UK: bought by other industries","=(Data!$D${r}-Data!$E${r})/Assumptions!$B$9/1000".replace("{r}",str(Y(2024))),"Same, J62 only"),
 ("Norway","=$B$16/1000*(1+Data!$G$%d)*(1-Assumptions!{c}14)"%Y(2024),"2023 figure carried to 2024 with EU and UK growth"),
 ("Switzerland","=$B$10/1000*{c}19*1000/($B$5-$B$6)","No use table found. Same ratio of purchases to J62 turnover as the EU"),
 ("Share that is services in scope","=1-$B$9+$B$9*Assumptions!{c}15","Consulting, facilities management and other, plus the custom part of programming"),
 ("Less captive and intra-group","=1-Assumptions!{c}16",""),
 ("Running spending in scope","=SUM({c}19:{c}22)*{c}23*{c}24",""),
 ("Plus bought-in projects booked as investment","=($B$13/1000+$B$14/Assumptions!$B$9/1000)*Assumptions!{c}17","EU and UK only; Norway and Switzerland are missing"),
 ("Market from the buyer side","={c}25+{c}26","")]
for i,(a,f,h) in enumerate(B,19):
    put(SZ,f"A{i}",a,bold=i==27);put(SZ,f"F{i}",h,wrap=True)
    for c in "BCD": put(SZ,f"{c}{i}",f.replace("{c}",c),PC if i in(23,24) else BN,bold=i==27)
head(SZ,30,["Supplier side (EUR bn, 2024)","Low","Base","High","","How"])
S_=[("Turnover of IT services firms, without Ireland","=($B$5-$B$6+$B$10+$B$11)/1000+$B$12/Assumptions!$B$9/1000","EU without Ireland, Switzerland, Norway, UK"),
 ("Share that is services in scope","={c}23","Same as buyer side"),
 ("Less sales to other IT services firms","=1-Data!$C$%d/$B$15"%Y(2024),"The industry's own purchases over all uses of the product"),
 ("Less sales outside Europe, net","=1-Assumptions!{c}18",""),
 ("Less captive and intra-group","=1-Assumptions!{c}16",""),
 ("Market from the supplier side","={c}31*{c}32*{c}33*{c}34*{c}35","")]
for i,(a,f,h) in enumerate(S_,31):
    put(SZ,f"A{i}",a,bold=i==36);put(SZ,f"F{i}",h)
    for c in "BCD": put(SZ,f"{c}{i}",f.replace("{c}",c),BN if i in(31,36) else PC,bold=i==36)
head(SZ,39,["Result (EUR bn, 2024)","Low","Base","High"])
put(SZ,"A40","Market size",bold=True);put(SZ,"A41","Gap: supplier side over buyer side")
for c in "BCD":
    put(SZ,f"{c}40",f"=Assumptions!{c}19*{c}27+(1-Assumptions!{c}19)*{c}36",BN,bold=True);put(SZ,f"{c}41",f"={c}36/{c}27-1",PC)
put(SZ,"A42","Low and High set every judgement to its unfavourable or favourable end at once, so they are outer bounds, not a likely range.")
head(SZ,44,["What moves the base result most (EUR bn)","At low value","At high value","Swing"])
def variant(k,c):   # market with judgement k (14..18) taken from column c, all others base
    a=lambda q:f"Assumptions!${c if q==k else 'C'}${q}"
    r=Y(2024); sc=f"(1-$B$9+$B$9*{a(15)})"
    eu=f"(Data!$B${r}-Data!$C${r})/1000*(1-{a(14)})"
    buy=f"(({eu})*(1+$B$10/($B$5-$B$6))+$C$20+$B$16/1000*(1+Data!$G${r})*(1-{a(14)}))*{sc}*(1-{a(16)})+($B$13/1000+$B$14/Assumptions!$B$9/1000)*{a(17)}"
    sup=f"$C$31*{sc}*$C$33*(1-{a(18)})*(1-{a(16)})"
    return f"=Assumptions!$C$19*({buy})+(1-Assumptions!$C$19)*({sup})"
for i,k in enumerate(range(14,19),45):
    put(SZ,f"A{i}",f"=Assumptions!A{k}");put(SZ,f"B{i}",variant(k,"B"),BN);put(SZ,f"C{i}",variant(k,"D"),BN);put(SZ,f"D{i}",f"=C{i}-B{i}",BN)

# Buyer industries
head(IN,4,["Industry (EU27, 2024)","Purchases of J62-63, EUR m","Share","Companies with 10+ staff","Purchases per company, EUR","Note"])
G=[("Manufacturing",[5516.93,1299.09,552.13,1405.43,986,2140.3,5565.89,4348.77,1857.34,1466.08,2329.82,4824.16,4955.97,4585.74,8865.43,9695.74,4188.73,1721.88,2813.36],147349+101839+61752+15975,""),
 ("Energy, water, waste",[9912.75,840.63,4226.78],None,"Company count incomplete at Eurostat"),
 ("Construction",[9359.9],None,"Company count incomplete at Eurostat"),
 ("Trade",[6572.98,35780.02,18772.64],209210+104955+43363+7986,""),
 ("Transport and logistics",[7241.41,1420.56,2916.44,9043.4,4235.73],57075+36867+16921+3428,""),
 ("Hotels and restaurants",[4116.51],149000+63622+18044+2181,""),
 ("Media and telecoms",[10226.18,4940.03,16886.87],None,"Count would include IT firms"),
 ("Banking, insurance, finance",[24252.16,8362.22,10700.6],None,"Company count incomplete at Eurostat"),
 ("Real estate",[281.91,5287.88],16000+7027+2907+410,""),
 ("Professional services and research",[49134.38,12421.24,8275.34,5577.4,4047.64],81882+39435+15273+2957,"Includes head offices, which buy for whole groups"),
 ("Administrative and support services",[5715.46,3439.91,2404,13785.65],55707+37583+22695+5872,""),
 ("Public administration",[23115.47],None,"Not covered by business statistics"),
 ("Education",[9011.04],None,"Mostly public"),
 ("Health and social care",[14214.11,5739.85],71768+34523+17400+5100,"Count covers businesses; many providers are public"),
 ("Other (farming, mining, leisure, other services)",[496.62,112.15,26.49,866.42,5777.4,1462.85,2122.96,411.53,1543.06],None,"")]
for i,(a,v,n_,t) in enumerate(G,5):
    put(IN,f"A{i}",a);put(IN,f"B{i}","="+"+".join(map(str,v)),INT);IN[f"B{i}"].font=F(color=BLUE);put(IN,f"C{i}",f"=B{i}/$B$20",PC)
    if n_: put(IN,f"D{i}",n_,INT);put(IN,f"E{i}",f"=B{i}*1000000/D{i}",INT)
    else: put(IN,f"D{i}","n/a");put(IN,f"E{i}","n/a")
    put(IN,f"F{i}",t)
put(IN,"A20","Total",bold=True);put(IN,"B20","=SUM(B5:B19)",INT,bold=True);put(IN,"C20","=SUM(C5:C19)",PC)
put(IN,"A21","Check against the use table (should be close to 0)");put(IN,"B21",f"=B20-(Data!B{Y(2024)}-Data!C{Y(2024)})",INT)
put(IN,"A22","Purchases: S1. Companies with 10 or more staff: S2. Smaller companies also buy, so the per-company figure is an upper bound. Purchases include information services and software work outside our scope.")
head(IN,25,["Country (2022)","All industries, EUR m","IT industry itself, EUR m","External purchases, EUR bn","Share of market","Source and note"])
CT=[("Germany",200122,73432,"S8, purchasers' prices"),("France",79771.18,25836.66,"S1"),("Italy",53974.5,12983.1,"S1"),("Netherlands",39471,17988,"S1"),("Belgium",29862.23,11143.9,"S1"),("Sweden",22080.51,5340.75,"S1"),("Spain",18498.8,6132.6,"S1"),("Denmark",15271.96,3309.52,"S1"),("Austria",14104.16,6640.48,"S1"),("Finland",11746.74,2756.27,"S1"),("Czechia",10824.27,4007.53,"S1"),("Portugal",5454.56,2229.04,"S1"),("Hungary",4784.11,661.22,"S1")]
for i,(a,t,o,s) in enumerate(CT,26):
    put(IN,f"A{i}",a);put(IN,f"B{i}",t,INT);put(IN,f"C{i}",o,INT);put(IN,f"D{i}",f"=(B{i}-C{i})/1000*(1-Assumptions!$C$14)",BN);put(IN,f"F{i}",s)
put(IN,"A39","Other EU, incl. Ireland and Poland");put(IN,"B39",f"=Data!B{Y(2022)}-SUM(B26:B38)",INT);put(IN,"C39",f"=Data!C{Y(2022)}-SUM(C26:C38)",INT);put(IN,"D39","=(B39-C39)/1000*(1-Assumptions!$C$14)",BN);put(IN,"F39","Remainder of the EU total")
put(IN,"A40","United Kingdom");put(IN,"D40",f"=(Data!D{Y(2022)}-Data!E{Y(2022)})/0.85276/1000",BN);put(IN,"F40","S7, J62 only, at the 2022 rate of 0.85276 (S6)")
put(IN,"A41","Norway");put(IN,"B41",12877.73,INT);put(IN,"C41",3300.99,INT);put(IN,"D41","=(B41-C41)/1000*(1-Assumptions!$C$14)",BN);put(IN,"F41","S8")
put(IN,"A42","Switzerland");put(IN,"D42","='Market size'!C22*Data!F%d/Data!F%d"%(Y(2022),Y(2024)),BN);put(IN,"F42","2024 estimate carried back to 2022")
for r in range(26,43): put(IN,f"E{r}",f"=D{r}/$D$43",PC)
put(IN,"A43","Total",bold=True);put(IN,"D43","=SUM(D26:D42)",BN,bold=True);put(IN,"E43","=SUM(E26:E42)",PC)

# Suppliers
head(SU,4,["Supplier","Currency","Prior year, m","Latest year, m","What is measured","Latest year ends","Weight of latest year in 2025","Europe share","In-scope share","Europe revenue 2025, EUR m","Share of market 2025","Growth, reported currency","Stated constant-currency or organic growth","Quality","Note","Link"])
SU.column_dimensions["P"].width=60; SU.row_dimensions[4].height=55
for i,(nm,cur,p,l,wh,fy,w,eu,isc,cc,q,u,nt) in enumerate(SUP,5):
    put(SU,f"A{i}",nm);put(SU,f"B{i}",cur);[setattr(put(SU,f"{k}{i}",v,INT),"font",F(color=BLUE)) for k,v in (("C",p),("D",l))];put(SU,f"E{i}",wh);put(SU,f"F{i}",fy)
    put(SU,f"G{i}",round(w,4),PC);put(SU,f"H{i}",eu,PC,key=eu<1);put(SU,f"I{i}",isc,PC,key=isc<1)
    put(SU,f"J{i}",f"=(D{i}*G{i}+C{i}*(1-G{i}))*H{i}*I{i}/INDEX(Assumptions!$C$6:$C$11,MATCH(B{i},Assumptions!$A$6:$A$11,0))",INT)
    put(SU,f"K{i}",f"=J{i}/1000/Forecast!$C$22",PC);put(SU,f"L{i}",f"=D{i}/C{i}-1",PC)
    put(SU,f"M{i}",cc if cc is not None else "n/a",PC);put(SU,f"N{i}",q);put(SU,f"O{i}",nt);c=put(SU,f"P{i}",u);c.hyperlink=u;c.font=F(color="0563C1",underline="single")
e=4+len(SUP); t=e+1
put(SU,f"A{t}","Total of named suppliers",bold=True);put(SU,f"J{t}",f"=SUM(J5:J{e})",INT,bold=True);put(SU,f"K{t}",f"=J{t}/1000/Forecast!$C$22",PC,bold=True)
put(SU,f"A{t+1}","Growth of the EUR reporters, weighted");put(SU,f"J{t+1}",f'=SUMPRODUCT((B5:B{e}="EUR")*H5:H{e}*I5:I{e}*D5:D{e})/SUMPRODUCT((B5:B{e}="EUR")*H5:H{e}*I5:I{e}*C5:C{e})-1',PC)
put(SU,f"E{t+1}","No currency effect, so the cleanest read on 2025 growth")
put(SU,f"A{t+2}","Same without Atos, which is restructuring")
at=5+[x[0] for x in SUP].index("Atos")
put(SU,f"J{t+2}",f'=(SUMPRODUCT((B5:B{e}="EUR")*H5:H{e}*I5:I{e}*D5:D{e})-H{at}*I{at}*D{at})/(SUMPRODUCT((B5:B{e}="EUR")*H5:H{e}*I5:I{e}*C5:C{e})-H{at}*I{at}*C{at})-1',PC)
put(SU,f"A{t+4}","Left out: Fujitsu, Deloitte, PwC and other large private firms (Europe IT services revenue not found in a usable form); Alten (mostly engineering, not IT services). Growth in USD, CAD and JPY is distorted by exchange rates.")
SU.freeze_panes="B5"

# Forecast
sub(FC,4,"Fitted equation, 2011-2024")
put(FC,"A6","Underlying trend (volume growth when GDP is flat)");put(FC,"B6",f"=INTERCEPT(Data!K{Y(2011)}:K{Y(2024)},Data!H{Y(2011)}:H{Y(2024)})",PC)
put(FC,"A7","GDP sensitivity (volume growth per point of GDP growth)");put(FC,"B7",f"=SLOPE(Data!K{Y(2011)}:K{Y(2024)},Data!H{Y(2011)}:H{Y(2024)})",X2)
put(FC,"A8","Share of past variation explained (R²)");put(FC,"B8",f"=RSQ(Data!K{Y(2011)}:K{Y(2024)},Data!H{Y(2011)}:H{Y(2024)})",X2)
put(FC,"A9","Only 14 yearly observations, so treat the trend and sensitivity as rough.")
FY=[2024,2025,2026,2027,2028,2029,2030]
head(FC,11,["Drivers"]+[str(y) for y in FY]+["CAGR 2024-30"])
put(FC,"A12","EU real GDP growth");put(FC,"A13","Price change")
for c,src in zip("CDEF","BCDE"): put(FC,f"{c}12",f"=Assumptions!{src}27",PC);put(FC,f"{c}13",f"=Assumptions!{src}28",PC)
for c in "GH": put(FC,f"{c}12","=Assumptions!$B$31",PC);put(FC,f"{c}13","=Assumptions!$B$32",PC)
head(FC,15,["Growth"]+[str(y) for y in FY]+[""]); head(FC,20,["Market size, EUR bn"]+[str(y) for y in FY]+["CAGR 2024-30"])
for k,(nm,ac) in enumerate([("Low","B"),("Base","C"),("High","D")]):
    g,m=16+k,21+k; put(FC,f"A{g}",nm);put(FC,f"A{m}",nm+" growth, base 2024 size")
    put(FC,f"B{m}","='Market size'!$C$40",BN)
    for j,c in enumerate("CDEFGH"):
        ai="" if c=="C" else f"*(1+Assumptions!${ac}$24)"
        put(FC,f"{c}{g}",f"=(1+Assumptions!${ac}$23+$B$7*{c}12)*(1+{c}13){ai}-1",PC)
        put(FC,f"{c}{m}",f"={'BCDEFG'[j]}{m}*(1+{c}{g})",BN)
    put(FC,f"I{m}",f"=(H{m}/B{m})^(1/6)-1",PC)
put(FC,"A25","Chosen scenario",bold=True)
for c in "BCDEFGH": put(FC,f"{c}25",f"=INDEX({c}21:{c}23,Assumptions!$B$36)",BN,bold=True)
put(FC,"I25","=(H25/B25)^(1/6)-1",PC,bold=True)
head(FC,27,["History in our scope, EUR bn"]+[str(y) for y in YRS]+["CAGR 2010-24"])
put(FC,"A28","2024 base size moved back with measured growth")
for i,y in enumerate(YRS): put(FC,f"{chr(66+i)}28",f"='Market size'!$C$40*Data!F{Y(y)}/Data!F{Y(2024)}",BN)
put(FC,"Q28","=(P28/B28)^(1/14)-1",PC)
ch=LineChart();ch.title="Market size by scenario, EUR bn";ch.height=8;ch.width=18
ch.add_data(Reference(FC,min_col=1,max_col=8,min_row=21,max_row=23),from_rows=True,titles_from_data=True);ch.set_categories(Reference(FC,min_col=2,max_col=8,min_row=20))
for s_,c in zip(ch.series,("6F8CB3","14263F","C9A45C")): s_.graphicalProperties.line.solidFill=c;s_.smooth=False
ch.y_axis.scaling.min=300;ch.roundedCorners=False;ch.title.overlay=False;ch.legend.overlay=False;ch.legend.position="b";ch.x_axis.delete=False;ch.y_axis.delete=False;ch.y_axis.number_format='0'
FC.add_chart(ch,"A31")

# Backtest
head(BT,4,["Starting year","Trend fitted","GDP sensitivity fitted","GDP forecast +1 year","GDP forecast +2 years","Source","Price change kept at","Predicted growth, 1 year","Actual","Error","Predicted growth, 2 years","Actual","Error","Simple rule error, 1 year","Simple rule error, 2 years"]);BT.row_dimensions[4].height=55
EC={2016:(1.6,1.8),2017:(2.1,1.9),2018:(2.0,1.9),2019:(1.4,1.4),2020:(4.1,3.0),2021:(4.3,2.5),2022:(.3,1.6),2023:(1.3,1.7)}
for i,(o,(a,b)) in enumerate(EC.items(),5):
    r=Y(o);R=f"Data!$K${Y(2011)}:$K${r},Data!$H${Y(2011)}:$H${r}"
    put(BT,f"A{i}",str(o));put(BT,f"B{i}",f"=INTERCEPT({R})",PC);put(BT,f"C{i}",f"=SLOPE({R})",X2);put(BT,f"D{i}",a/100,PC);put(BT,f"E{i}",b/100,PC);put(BT,f"F{i}",f"E{o-2000}")
    put(BT,f"G{i}",f"=Data!J{r}",PC)
    put(BT,f"H{i}",f"=(1+B{i}+C{i}*D{i})*(1+G{i})-1",PC);put(BT,f"I{i}",f"=Data!F{r+1}/Data!F{r}-1",PC);put(BT,f"J{i}",f"=(1+H{i})/(1+I{i})-1",PC)
    put(BT,f"N{i}",f"=(1+AVERAGE(Data!G{r-2}:G{r}))/(1+I{i})-1",PC)
    if o<2023:
        put(BT,f"K{i}",f"=(1+H{i})*(1+B{i}+C{i}*E{i})*(1+G{i})-1",PC);put(BT,f"L{i}",f"=Data!F{r+2}/Data!F{r}-1",PC);put(BT,f"M{i}",f"=(1+K{i})/(1+L{i})-1",PC)
        put(BT,f"O{i}",f"=(1+AVERAGE(Data!G{r-2}:G{r}))^2/(1+L{i})-1",PC)
def mape(c,z): return f"=SUMPRODUCT(ABS({c}5:{c}{z}))/COUNT({c}5:{c}{z})"
put(BT,"A15","Average miss",bold=True);put(BT,"J15",mape("J",12),PC,bold=True);put(BT,"M15",mape("M",11),PC,bold=True);put(BT,"N15",mape("N",12),PC,bold=True);put(BT,"O15",mape("O",11),PC,bold=True)
put(BT,"A16","Average bias");[put(BT,f"{c}16",f"=AVERAGE({c}5:{c}{z})",PC) for c,z in (("J",12),("M",11),("N",12),("O",11))]
for i,tx in enumerate(["Error = how far the predicted market size was from the actual one. Negative means the forecast was too low.",
 "Simple rule: growth stays at the average of the last three years. The model is only worth using if it beats this.",
 "Limits: the history is today's revised data, not the data published at the time, and it assumes the starting year was already known. Real forecasts would have been somewhat worse.",
 "The test covers the fitted equation. The slower base trend and the AI effect on the Assumptions sheet are judgements and cannot be tested yet.",
 "Five equations were compared and this one had the smallest average miss. With only eight starting years, the advantage is small and could be chance.",
 "2022: the Commission gave 1.6% as growth after 2023, read here as 2024."],18): put(BT,f"A{i}",tx)

# Company view
put(CO,"A4","Company",bold=True);put(CO,"B4","Tieto",key=True);CO["B4"].font=F(bold=True,color=BLUE)
dv=DataValidation(type="list",formula1=f"=Suppliers!$A$5:$A${e}",allow_blank=False);CO.add_data_validation(dv);dv.add("B4")
put(CO,"A5","Europe revenue 2025, EUR m");put(CO,"B5",f"=INDEX(Suppliers!J5:J{e},MATCH(B4,Suppliers!A5:A{e},0))",INT)
put(CO,"A6","Latest growth, reported currency");put(CO,"B6",f"=INDEX(Suppliers!L5:L{e},MATCH(B4,Suppliers!A5:A{e},0))",PC)
put(CO,"A7","Quality of the revenue figure");put(CO,"B7",f"=INDEX(Suppliers!N5:N{e},MATCH(B4,Suppliers!A5:A{e},0))")
put(CO,"A8","Change in market share per year (relative)");put(CO,"B8",0,PC,key=True);put(CO,"C8","0% = grows with its market. -2% = loses 2% of its share each year")
head(CO,10,["Countries served","1 = yes, 0 = no","Share of market"]);head(CO,10,["Industries served","1 = yes, 0 = no","Share of market"],5)
CO.column_dimensions["E"].width=44
nord={"Sweden","Finland","Norway","Denmark"}
for i in range(17):
    r=11+i;nm=([c[0] for c in CT]+["Other EU","United Kingdom","Norway","Switzerland"])[i]
    put(CO,f"A{r}",f"='Buyer industries'!A{26+i}");put(CO,f"B{r}",1 if nm in nord else 0,'0',key=True);put(CO,f"C{r}",f"='Buyer industries'!E{26+i}",PC)
for i in range(15):
    r=11+i;put(CO,f"E{r}",f"='Buyer industries'!A{5+i}");put(CO,f"F{r}",1,'0',key=True);put(CO,f"G{r}",f"='Buyer industries'!C{5+i}",PC)
put(CO,"A29","Share served",bold=True);put(CO,"C29","=SUMPRODUCT(B11:B27,C11:C27)",PC,bold=True);put(CO,"G29","=SUMPRODUCT(F11:F25,G11:G25)",PC,bold=True)
head(CO,31,["EUR bn"]+[str(y) for y in FY]+["CAGR 2025-30"])
put(CO,"A32","Whole market (chosen scenario)");put(CO,"A33","Addressable market for this company",bold=True);put(CO,"A34","Company revenue at this path");put(CO,"A35","Share of addressable market")
for j,c in enumerate("BCDEFGH"):
    put(CO,f"{c}32",f"=Forecast!{c}25",BN);put(CO,f"{c}33",f"={c}32*$C$29*$G$29",BN,bold=True)
    if j: 
        put(CO,f"{c}34","=B5/1000" if c=="C" else f"={'BCDEFGH'[j-1]}34*{c}33/{'BCDEFGH'[j-1]}33*(1+$B$8)",'#,##0.00');put(CO,f"{c}35",f"=IF({c}33=0,0,{c}34/{c}33)",PC)
for r in (32,33,34): put(CO,f"I{r}",f"=IF(C{r}=0,0,(H{r}/C{r})^(1/5)-1)",PC)
put(CO,"A37","Assumes that an industry's share is the same in every country, and that company revenue comes only from the countries marked. The example marks the Nordic countries for Tieto.")

# Benchmark
head(BM,4,["IT services, Europe (Gartner)","Year","USD bn","Growth","EUR bn at average rate","Our base, EUR bn","Source"])
for i,(a,y,u,g,s) in enumerate([("Published Nov 2023",2024,427.350,.118,"G1"),("Published Nov 2024",2024,448.572,.066,"G2"),("Published Nov 2024",2025,489.767,.092,"G2"),("Published Nov 2025",2025,490.398,.090,"G3"),("Published Nov 2025",2026,539.927,.101,"G3"),("Published Nov 2026",2026,460.270,.054,"G4"),("Published Nov 2026",2027,481.387,.046,"G4")],5):
    put(BM,f"A{i}",a);put(BM,f"B{i}",str(y));put(BM,f"C{i}",u,BN);put(BM,f"D{i}",g,PC);put(BM,f"G{i}",s)
    rate="Assumptions!$B$6" if y==2024 else "Assumptions!$C$6"
    put(BM,f"E{i}",f"=C{i}/{rate}",BN);put(BM,f"F{i}",f"=Forecast!{'BCDE'[y-2024]}22",BN)
put(BM,"A13","Gartner 2025, latest view (2026 level less 2026 growth)");put(BM,"C13","=C10/(1+D10)",BN);put(BM,"E13","=C13/Assumptions!$C$6",BN);put(BM,"F13","=Forecast!C22",BN);put(BM,"B13","2025")
put(BM,"A14","Our base over Gartner, 2025");put(BM,"F14","=F13/E13-1",PC)
for i,tx in enumerate(["2026 and 2027 are converted at the 2025 average rate, so the growth shown is not changed by currency.",
 "Gartner moved cloud infrastructure into its own line in the November 2026 table, which appears to explain most of the drop for 2026 (539.9 to 460.3; the new cloud line is 64.9). Scope changes of this size are normal, so compare growth rates before levels.",
 "Gartner's Europe also covers countries we leave out, and its method counts sales of over a thousand vendors."],16): put(BM,f"A{i}",tx)

# Summary
head(SM,4,["Result, base case","2024","2025","2026","2027","2028","2029","2030","CAGR 2024-30"])
for r,(nm,k) in enumerate([("Market size, EUR bn",22),("Low growth",21),("High growth",23)],5):
    put(SM,f"A{r}",nm,bold=r==5)
    for c in "BCDEFGH": put(SM,f"{c}{r}",f"=Forecast!{c}{k}",BN,bold=r==5)
    put(SM,f"I{r}",f"=Forecast!I{k}",PC,bold=r==5)
put(SM,"A8","Growth, base case")
for c in "CDEFGH": put(SM,f"{c}8",f"=Forecast!{c}17",PC)
head(SM,10,["How sure is the 2024 size?","Low","Base","High"])
for r,(nm,k) in enumerate([("From the buyer side",27),("From the supplier side",36),("Average, used in the model",40)],11):
    put(SM,f"A{r}",nm,bold=r==13)
    for c in "BCD": put(SM,f"{c}{r}",f"='Market size'!{c}{k}",BN,bold=r==13)
put(SM,"A14","Low and High combine every judgement at its extreme, so they are outer bounds.")
head(SM,16,["How good is the growth equation?","1 year ahead","2 years ahead"])
put(SM,"A17","Average miss in past tests");put(SM,"B17","=Backtest!J15",PC);put(SM,"C17","=Backtest!M15",PC)
put(SM,"A18","Average miss of a simple three-year average");put(SM,"B18","=Backtest!N15",PC);put(SM,"C18","=Backtest!O15",PC)
head(SM,20,["Cross-checks for 2025","Value"])
put(SM,"A21","Gartner, EUR bn, latest view");put(SM,"B21","=Benchmark!E13",BN)
put(SM,"A22","Our base over Gartner");put(SM,"B22","=Benchmark!F14",PC)
put(SM,"A23","Share of market held by the 26 named suppliers");put(SM,"B23",f"=Suppliers!K{t}",PC)
put(SM,"A24","Growth of the EUR-reporting suppliers");put(SM,"B24",f"=Suppliers!J{t+1}",PC)
put(SM,"A25","Same without Atos, which is restructuring");put(SM,"B25",f"=Suppliers!J{t+2}",PC)
put(SM,"A26","Growth of EU J62 turnover (wider than our scope)");put(SM,"B26",f"=Data!L{Y(2025)}/Data!L{Y(2024)}-1",PC)
sub(SM,28,"How to use")
for i,tx in enumerate(["1. Change the yellow cells on Assumptions. Everything else recalculates.","2. On Company view, pick a company and mark the countries and industries it serves.","3. Blue = typed from a source, black = calculated, green = taken from another sheet, yellow = judgement.","4. For another market, replace Data, Suppliers and the shares on Market size; the structure stays the same.",
 "This is a personal analytical project, not investment advice and not a rating product."],29): put(SM,f"A{i}",tx)
for ws in wb:
    ws.page_setup.orientation="landscape";ws.page_setup.fitToWidth=1;ws.page_setup.fitToHeight=0;ws.sheet_properties.pageSetUpPr.fitToPage=True
wb.save(OUT)
