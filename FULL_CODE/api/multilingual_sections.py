"""AI-assisted Hinglish, Hindi (Devanagari), Tenglish, and Telugu translations for all 107 ASHA protocol sections (pending review by native speakers and a clinician).

Preserves every clinical number, threshold, duration, age cut-off, and section ID verbatim
from FULL_CODE/index/sections.json.
"""

from __future__ import annotations

from typing import Dict

LangMap = Dict[str, str]

SECTION_SUMMARIES: Dict[str, LangMap] = {
    # ------------------------------------------------------------------ ANC (16)
    "ANC-1.1": {
        "hinglish": "Garbhavati mahila ka registration 12 hafte ke andar (jitna jaldi ho sake) karein aur MCP card dein. Register/visit list mein EDD = LMP + 280 din calculate hota hai (ANC-1.1).",
        "hindi_script": "गर्भवती महिला का पंजीकरण 12 सप्ताह के भीतर (जितनी जल्दी हो सके) करें और MCP कार्ड दें। रजिस्टर में EDD = LMP + 280 दिन से निकाला जाता है (ANC-1.1)।",
        "tenglish": "Garbhini mahila registration 12 varala lopu (entha tvaraga aithe antha tvaraga) chesi MCP card ivvandi. Register lo EDD = LMP + 280 rojulu ga lekkagattali (ANC-1.1).",
        "telugu_script": "గర్భిణీ మహిళ నమోదు 12 వారాల లోపు (వీలైనంత త్వరగా) చేసి MCP కార్డు ఇవ్వండి. రిజిస్టర్‌లో EDD = LMP + 280 రోజులుగా లెక్కిస్తారు (ANC-1.1).",
    },
    "ANC-1.2": {
        "hinglish": "Kam se kam 4 ANC check-up zaroori hain: 1st (12 hafte ke andar), 2nd (14–26 hafte), 3rd (28–34 hafte), 4th (36 hafte se term tak). Koi check-up chhoote to jaldi karwayein (ANC-1.2).",
        "hindi_script": "कम से कम 4 ANC जांच ज़रूरी हैं: 1ली (12 सप्ताह के अंदर), 2री (14–26 सप्ताह), 3री (28–34 सप्ताह), 4थी (36 सप्ताह से प्रसव तक)। कोई जांच छूटे तो जल्द कराएं (ANC-1.2)।",
        "tenglish": "Kanisam 4 ANC check-ups tappanisari: 1st (12 varala lopu), 2nd (14–26 varalu), 3rd (28–34 varalu), 4th (36 varala nundi delivery varaku). Check-up miss aithe ventane cheyinchandi (ANC-1.2).",
        "telugu_script": "కనీసం 4 ANC పరీక్షలు తప్పనిసరి: 1వ (12 వారాల లోపు), 2వ (14–26 వారాలు), 3వ (28–34 వారాలు), 4వ (36 వారాల నుండి ప్రసవం వరకు). పరీక్ష మిస్ అయితే వెంటనే చేయించండి (ANC-1.2).",
    },
    "ANC-1.3": {
        "hinglish": "PMSMA ke tahat har mahine ki 9 tarikh ko 2nd aur 3rd trimester ki har garbhavati mahila ko doctor check-up ke liye laayein; high-risk cases track kiye jaate hain (ANC-1.3).",
        "hindi_script": "PMSMA के अंतर्गत हर महीने की 9 तारीख को दूसरी और तीसरी तिमाही की सभी गर्भवती महिलाओं को डॉक्टर जांच के लिए लाएं; हाई-रिस्क मामलों को ट्रैक किया जाता है (ANC-1.3)।",
        "tenglish": "PMSMA dwara prati nela 9va tedina 2nd mariyu 3rd trimester garbhini mahilalanu doctor check-up ku teesukellandi; high-risk cases track chestaru (ANC-1.3).",
        "telugu_script": "PMSMA కింద ప్రతి నెల 9వ తేదీన 2వ, 3వ త్రైమాసికంలోని గర్భిణీ మహిళలను డాక్టర్ పరీక్షకు తీసుకువెళ్లండి; హై-రిస్క్ కేసులను ట్రాక్ చేస్తారు (ANC-1.3).",
    },
    "ANC-1.4": {
        "hinglish": "Har ANC check-up mein ANM wajan, BP, haemoglobin (Hb), peshab mein protein aur sugar, aur pet ki jaanch karti hai; saath hi IFA, calcium, Td aur deworming deti hai (ANC-1.4).",
        "hindi_script": "हर ANC जांच में ANM वजन, BP, हीमोग्लोबिन (Hb), पेशाब में प्रोटीन व शुगर और पेट की जांच करती हैं; साथ ही IFA, कैल्शियम, Td और कीड़े की दवा देती हैं (ANC-1.4)।",
        "tenglish": "Prati ANC check-up lo ANM baruvu, BP, haemoglobin (Hb), urine lo protein mariyu sugar, kadupu pariksha chestaru; IFA, calcium, Td, deworming istaru (ANC-1.4).",
        "telugu_script": "ప్రతి ANC పరీక్షలో ANM బరువు, BP, హిమోగ్లోబిన్ (Hb), మూత్రంలో ప్రోటీన్ మరియు షుగర్, కడుపు పరీక్ష చేస్తారు; IFA, క్యాల్షియం, Td, నులిపురుగుల మాత్ర ఇస్తారు (ANC-1.4).",
    },
    "ANC-2.1": {
        "hinglish": "Pregnancy plan karte samay aur first trimester ke ant tak rozana 400 mcg folic acid ki ek goli leni chahiye (ANC-2.1).",
        "hindi_script": "गर्भधारण की योजना बनाते समय और पहली तिमाही के अंत तक रोज़ाना 400 mcg फोलिक एसिड की एक गोली लेनी चाहिए (ANC-2.1)।",
        "tenglish": "Pregnancy plan chese samayam lo mariyu modati trimester mugise varaku roju 400 mcg folic acid tablet okati vesukovali (ANC-2.1).",
        "telugu_script": "గర్భధారణకు ముందు నుండి మొదటి త్రైమాసికం (first trimester) ముగిసే వరకు రోజుకు 400 mcg ఫోలిక్ యాసిడ్ మాత్ర వేసుకోవాలి (ANC-2.1).",
    },
    "ANC-2.2": {
        "hinglish": "2nd trimester se 180 din tak aur delivery ke baad bhi 180 din (6 mahine) tak roz 1 Red IFA goli (60 mg elemental iron + 500 mcg folic acid) dein. IFA aur calcium saath na lein; bukhar/dast mein bukhar theek hone tak rokein (ANC-2.2).",
        "hindi_script": "दूसरी तिमाही से 180 दिन तक और प्रसव के बाद भी 180 दिन (6 महीने) तक रोज़ 1 लाल IFA गोली (60 mg आयरन + 500 mcg फोलिक एसिड) दें। IFA और कैल्शियम साथ न लें (ANC-2.2)।",
        "tenglish": "2nd trimester nundi 180 rojulu mariyu delivery taruvata 180 rojulu (6 nelalu) roju 1 Red IFA tablet (60 mg iron + 500 mcg folic acid) ivvali. IFA mariyu calcium kalipi vesukokudadu (ANC-2.2).",
        "telugu_script": "2వ త్రైమాసికం నుండి 180 రోజులు మరియు ప్రసవం తర్వాత 180 రోజులు (6 నెలలు) రోజుకు 1 ఎరుపు IFA మాత్ర (60 mg ఐరన్ + 500 mcg ఫోలిక్ యాసిడ్) ఇవ్వాలి. IFA, క్యాల్షియం కలిపి వేసుకోకూడదు (ANC-2.2).",
    },
    "ANC-2.3": {
        "hinglish": "14 hafte se delivery ke 6 mahine baad tak din mein 2 baar calcium goli (500 mg elemental calcium + 250 IU vitamin D3 — kul 1 g/din) khane ke saath dein. Khali pet ya IFA ke saath na dein (ANC-2.3).",
        "hindi_script": "14 सप्ताह से प्रसव के 6 महीने बाद तक दिन में 2 बार कैल्शियम गोली (500 mg कैल्शियम + 250 IU विटामिन D3 — कुल 1 g/दिन) भोजन के साथ दें। खाली पेट या IFA के साथ न लें (ANC-2.3)।",
        "tenglish": "14 varala nundi delivery taruvata 6 nelala varaku rojuku 2 sarlu calcium tablet (500 mg calcium + 250 IU vitamin D3 — mottham 1 g/day) bhojanam tho ivvali. Khali kadupu tho leda IFA tho kalipi ivvakudadu (ANC-2.3).",
        "telugu_script": "14 వారాల నుండి ప్రసవం తర్వాత 6 నెలల వరకు రోజుకు 2 సార్లు క్యాల్షియం మాత్ర (500 mg క్యాల్షియం + 250 IU విటమిన్ D3 — మొత్తం 1 g/రోజు) భోజనంతో ఇవ్వాలి. ఖాళీ కడుపుతో లేదా IFAతో కలిపి వేయకూడదు (ANC-2.3).",
    },
    "ANC-2.4": {
        "hinglish": "Albendazole 400 mg ki 1 goli (single dose) first trimester ke baad (preferable 2nd trimester mein) dein. First trimester mein bilkul na dein (ANC-2.4).",
        "hindi_script": "Albendazole 400 mg की 1 गोली (सिंगल डोज़) पहली तिमाही के बाद (अधिमानतः दूसरी तिमाही में) दें। पहली तिमाही में बिल्कुल न दें (ANC-2.4)।",
        "tenglish": "Albendazole 400 mg okka tablet (single dose) modati trimester taruvata (2nd trimester lo) ivvali. Modati trimester lo asalu ivvakudadu (ANC-2.4).",
        "telugu_script": "Albendazole 400 mg ఒక మాత్ర (single dose) మొదటి త్రైమాసికం తర్వాత (2వ త్రైమాసికంలో) ఇవ్వాలి. మొదటి త్రైమాసికంలో అస్సలు ఇవ్వకూడదు (ANC-2.4).",
    },
    "ANC-2.5": {
        "hinglish": "Pregnancy mein Td-1 jaldi lagwayein aur Td-2, Td-1 ke 4 hafte baad dein; agar pichhle 3 saal ki pregnancy mein 2 TT/Td lage hon to sirf 1 Td-Booster dein (ANC-2.5, IMM-4.1).",
        "hindi_script": "गर्भावस्था में Td-1 जल्दी लगवाएं और Td-2, Td-1 के 4 सप्ताह बाद दें; यदि पिछले 3 वर्षों में किसी गर्भावस्था में 2 TT/Td लगे हों तो केवल 1 Td-बूस्टर दें (ANC-2.5, IMM-4.1)।",
        "tenglish": "Pregnancy lo Td-1 tvaraga veyinchali, Td-2 ni Td-1 taruvata 4 varalaku ivvali; gatha 3 samvatsaralalo 2 TT/Td doses teesukunte okka Td-Booster matrame ivvali (ANC-2.5, IMM-4.1).",
        "telugu_script": "గర్భధారణలో Td-1 త్వరగా వేయాలి, Td-2 ను Td-1 తర్వాత 4 వారాలకు ఇవ్వాలి; గత 3 సంవత్సరాలలో 2 TT/Td డోసులు తీసుకుంటే ఒక Td-Booster మాత్రమే ఇవ్వాలి (ANC-2.5, IMM-4.1).",
    },
    "ANC-3.1": {
        "hinglish": "Hb cut-off: 1st/3rd trimester mein normal >= 11.0 g/dL (mild 10.0–10.9, moderate 7.0–9.9, severe < 7.0); 2nd trimester mein normal >= 10.5 g/dL (mild 9.5–10.4, moderate 7.0–9.4, severe < 7.0) (ANC-3.1).",
        "hindi_script": "Hb सीमा (g/dL): 1ली/3री तिमाही में सामान्य >= 11.0 (हल्का 10.0–10.9, मध्यम 7.0–9.9, गंभीर < 7.0); 2री तिमाही में सामान्य >= 10.5 (हल्का 9.5–10.4, मध्यम 7.0–9.4, गंभीर < 7.0) (ANC-3.1)।",
        "tenglish": "Hb cut-offs (g/dL): 1st/3rd trimester lo normal >= 11.0 (mild 10.0–10.9, moderate 7.0–9.9, severe < 7.0); 2nd trimester lo normal >= 10.5 (mild 9.5–10.4, moderate 7.0–9.4, severe < 7.0) (ANC-3.1).",
        "telugu_script": "Hb కొలతలు (g/dL): 1వ/3వ త్రైమాసికంలో సాధారణం >= 11.0 (తేలిక 10.0–10.9, మధ్యస్థం 7.0–9.9, తీవ్రం < 7.0); 2వ త్రైమాసికంలో >= 10.5 (తేలిక 9.5–10.4, మధ్యస్థం 7.0–9.4, తీవ్రం < 7.0) (ANC-3.1).",
    },
    "ANC-3.2": {
        "hinglish": "Mild/moderate anaemia mein ANM/MO ki salah se 1 mahine tak roz 2 Red IFA goli dein aur phir Hb check karein. Agar Hb < 7 g/dL (severe) ho to FRU/District Hospital turant refer karein (ANC-3.2, ESC-2.5).",
        "hindi_script": "हल्के/मध्यम एनीमिया में ANM/MO की सलाह से 1 महीने तक रोज़ 2 लाल IFA गोली दें और फिर Hb जांचें। Hb < 7 g/dL (गंभीर) होने पर तुरंत FRU/जिला अस्पताल रेफर करें (ANC-3.2, ESC-2.5)।",
        "tenglish": "Mild/moderate anaemia unte ANM/MO salahatho 1 nela roju 2 Red IFA tablets ichi malli Hb pariksha cheyandi. Hb 7 g/dL kanna takkuva (severe) unte ventane FRU/District Hospital ku refer cheyandi (ANC-3.2, ESC-2.5).",
        "telugu_script": "తేలికపాటి/మధ్యస్థ రక్తహీనత ఉంటే ANM/MO సలహాతో 1 నెల రోజుకు 2 ఎరుపు IFA మాత్రలు ఇచ్చి మళ్లీ Hb పరీక్ష చేయండి. Hb < 7 g/dL (తీవ్రం) అయితే వెంటనే FRU/జిల్లా ఆసుపత్రికి రిఫర్ చేయండి (ANC-3.2, ESC-2.5).",
    },
    "ANC-4.1": {
        "hinglish": "Pregnancy mein BP 140/90 mmHg ya usse zyada (4 ghante ke gap par do readings) hona high-risk pregnancy hai. Mahila ko usi din Medical Officer ke paas refer karein (ANC-4.1, ESC-2.3).",
        "hindi_script": "गर्भावस्था में BP 140/90 mmHg या अधिक (कम से कम 4 घंटे के अंतर पर दो रीडिंग) होना हाई-रिस्क गर्भावस्था है। महिला को उसी दिन मेडिकल ऑफिसर के पास रेफर करें (ANC-4.1, ESC-2.3)।",
        "tenglish": "Pregnancy lo BP 140/90 mmHg leda ekkuva (4 gantala gap tho rendu readings lo) unte adi high-risk pregnancy. Ade roju Medical Officer daggara refer cheyandi (ANC-4.1, ESC-2.3).",
        "telugu_script": "గర్భధారణలో BP 140/90 mmHg లేదా అంతకంటే ఎక్కువ (4 గంటల తేడాతో రెండు రీడింగులలో) ఉంటే అది హై-రిస్క్ గర్భధారణ. అదే రోజు మెడికల్ ఆఫీసర్ వద్దకు రిఫర్ చేయండి (ANC-4.1, ESC-2.3).",
    },
    "ANC-4.2": {
        "hinglish": "Pre-eclampsia = high BP + urine mein protein (tej sar dard, dhundhla dikhna, chehre/haath par sujan, kam peshab). Eclampsia = iske saath jhatke/fits. Yeh danger sign hai — turant refer karein (ANC-4.2, ESC-2.2, ESC-2.3).",
        "hindi_script": "प्री-एक्लम्पसिया = हाई BP + पेशाब में प्रोटीन (तेज सिरदर्द, धुंधला दिखना, चेहरे/हाथ में सूजन, कम पेशाब)। एक्लम्पसिया = इसके साथ झटके। यह खतरे का संकेत है — तुरंत रेफर करें (ANC-4.2, ESC-2.2, ESC-2.3)।",
        "tenglish": "Pre-eclampsia = high BP + urine lo protein (tivra thala noppi, chupu masaka, mukham/chethula vaapu, urine taggadam). Eclampsia = deentho paatu fits/murcha. Idi danger sign — ventane refer cheyandi (ANC-4.2, ESC-2.2, ESC-2.3).",
        "telugu_script": "ప్రీ-ఎక్లాంప్సియా = అధిక BP + మూత్రంలో ప్రోటీన్ (తీవ్ర తలనొప్పి, చూపు మసకబారడం, ముఖం/చేతుల వాపు, మూత్రం తగ్గడం). ఎక్లాంప్సియా = వీటితో పాటు మూర్ఛలు. ఇవి ప్రమాద సంకేతాలు — వెంటనే రిఫర్ చేయండి (ANC-4.2, ESC-2.2, ESC-2.3).",
    },
    "ANC-5.1": {
        "hinglish": "High-risk pregnancy (severe anaemia, high BP, diabetes, thyroid, pichhla caesarean, judwa bachche, bad obstetric history, Rh-negative, HIV/TB/malaria) wali mahilaon ko PMSMA (ANC-1.3) par doctor se dikhwayein aur hospital delivery plan karein (ANC-5.1).",
        "hindi_script": "हाई-रिस्क गर्भावस्था (गंभीर एनीमिया, हाई BP, शुगर, थायरॉइड, पिछला सिज़ेरियन, जुड़वा बच्चे, Rh-नेगेटिव, HIV/TB/मलेरिया) वाली महिलाओं को PMSMA (ANC-1.3) पर डॉक्टर से दिखाएं और अस्पताल में प्रसव की योजना बनाएं (ANC-5.1)।",
        "tenglish": "High-risk garbhini mahilalu (severe anaemia, high BP, diabetes, pichhla LSCS/caesarean, twins, Rh-negative, HIV/TB/malaria) tappakunda PMSMA (ANC-1.3) lo doctor daggara chupinchukoni hospital delivery plan cheyali (ANC-5.1).",
        "telugu_script": "హై-రిస్క్ గర్భిణీ మహిళలు (తీవ్ర రక్తహీనత, అధిక BP, షుగర్, గత సిజేరియన్, కవలలు, Rh-నెగెటివ్, HIV/TB/మలేరియా) తప్పనిసరిగా PMSMA (ANC-1.3) లో డాక్టర్‌ను చూపించి ఆసుపత్రిలో ప్రసవం ప్లాన్ చేయాలి (ANC-5.1).",
    },
    "ANC-5.2": {
        "hinglish": "Delivery ke liye pehle se taiyari rakhein: hospital ka chunav, transport, paise, sahayak, blood donor aur MCP card. Ambulance numbers: 102 (free pregnancy/infant transport) aur 108 (emergency) (ANC-5.2).",
        "hindi_script": "प्रसव के लिए पहले से तैयारी रखें: अस्पताल, वाहन, पैसे, साथ जाने वाला व्यक्ति, रक्तदाता और MCP कार्ड। एम्बुलेंस नंबर: 102 (गर्भवती/शिशु के लिए मुफ्त वाहन) और 108 (आपातकाल) (ANC-5.2)।",
        "tenglish": "Prasavam kosam mundugane siddham cheyandi: hospital, transport, dabbu, sahayakulu, blood donor mariyu MCP card ready ga unchandi. Ambulance numbers: 102 (free) mariyu 108 (emergency) (ANC-5.2).",
        "telugu_script": "ప్రసవానికి ముందే సిద్ధం చేయండి: ఆసుపత్రి, రవాణా, డబ్బు, తోడు వ్యక్తి, రక్తదాత మరియు MCP కార్డు సిద్ధంగా ఉంచండి. అంబులెన్స్ నంబర్లు: 102 (ఉచిత రవాణా) మరియు 108 (అత్యవసరం) (ANC-5.2).",
    },
    "ANC-5.3": {
        "hinglish": "JSSK ke tahat sarkari hospital mein delivery (caesarean sahit), dawai, jaanch, khana, khoon, ghar se aana-jaana aur 48 ghante baad ghar chhodna bilkul muft hai; 1 saal tak ke beemar shishu ko bhi muft ilaj aur transport milta hai (ANC-5.3).",
        "hindi_script": "JSSK के तहत सरकारी अस्पताल में प्रसव (सिज़ेरियन सहित), दवा, जांच, भोजन, खून, घर से आने-जाने और 48 घंटे बाद घर छोड़ने की सुविधा मुफ्त है; 1 वर्ष तक के बीमार शिशु का इलाज व परिवहन भी मुफ्त है (ANC-5.3)।",
        "tenglish": "JSSK kinda government hospital lo prasavam (caesarean tho saha), mandulu, tests, bhojanam, raktham, free transport mariyu 48 gantala taruvata intiki drop cheyadam free; 1 samvatsaram lopu unna jabbu biddaku kuda ilaj & transport free (ANC-5.3).",
        "telugu_script": "JSSK కింద ప్రభుత్వ ఆసుపత్రిలో ప్రసవం (సిజేరియన్‌తో సహా), మందులు, పరీక్షలు, భోజనం, రక్తం, ఉచిత రవాణా మరియు 48 గంటల తర్వాత ఇంటికి పంపడం పూర్తిగా ఉచితం; 1 ఏడాది లోపు జబ్బు పడిన శిశువుకు కూడా చికిత్స, రవాణా ఉచితం (ANC-5.3).",
    },

    # ------------------------------------------------------------------ IMM (11)
    "IMM-1.1": {
        "hinglish": "Chandrapuri mein Budhwar aur Shanivar ko teeka lagta hai. Do doses mein kam se kam 4 hafte ka gap rakhein; der hone par series dobara shuru na karein. Halka bukhar/dast ho to bhi teeka de sakte hain; teeke ke baad 30 minute baithein (IMM-1.1).",
        "hindi_script": "चंद्रापुरी में बुधवार और शनिवार को टीकाकरण होता है। दो खुराकों के बीच कम से कम 4 सप्ताह का अंतर रखें; देरी होने पर श्रृंखला फिर से शुरू न करें। हल्के बुखार/दस्त में भी टीका लग सकता है; टीके के बाद 30 मिनट रुकें (IMM-1.1)।",
        "tenglish": "Chandrapuri lo Budhavaram mariyu Shanivaram teekalu vestaru. Rendu doses madhya kanisam 4 varala gap undali; late aina series malli start cheyakudadu. Teeka taruvata 30 nimishalu akkade undali (IMM-1.1).",
        "telugu_script": "చంద్రాపురిలో బుధవారం మరియు శనివారం టీకాలు వేస్తారు. రెండు డోసుల మధ్య కనీసం 4 వారాల గ్యాప్ ఉండాలి; ఆలస్యమైనా మళ్లీ మొదటి నుండి వేయవద్దు. టీకా తర్వాత 30 నిమిషాలు అక్కడే ఉండాలి (IMM-1.1).",
    },
    "IMM-1.2": {
        "hinglish": "Har session se pehle ASHA/ANM register se bachchon aur garbhavatiyon ki due list banakar unhe bulayein, aur har lage teeke ki tarikh MCP card aur register mein darj karein (IMM-1.2).",
        "hindi_script": "हर सत्र से पहले ASHA/ANM रजिस्टर से बच्चों और गर्भवती महिलाओं की ड्यू लिस्ट बनाकर उन्हें बुलाएं, और हर लगे टीके की तारीख MCP कार्ड व रजिस्टर में दर्ज करें (IMM-1.2)।",
        "tenglish": "Prati session mundu ASHA/ANM register nundi due list tayaru chesi pillalu mariyu garbhini mahilalanu pilavali; prati dose date MCP card mariyu register lo rayali (IMM-1.2).",
        "telugu_script": "ప్రతి సెషన్‌కు ముందు ASHA/ANM రిజిస్టర్ నుండి డ్యూ లిస్ట్ తయారు చేసి పిల్లలను, గర్భిణులను పిలవాలి; ప్రతి టీకా తేదీని MCP కార్డు, రిజిస్టర్‌లో రాయాలి (IMM-1.2).",
    },
    "IMM-2.1": {
        "hinglish": "Janam ke samay teeke: BCG (janam par, adhiktam 1 saal tak), HepB-0 (janam ke 24 ghante ke andar), OPV-0 (janam ke pehle 15 din ke andar) (IMM-2.1).",
        "hindi_script": "जन्म के समय टीके: BCG (जन्म पर, अधिकतम 1 वर्ष तक), HepB-0 (जन्म के 24 घंटे के भीतर), OPV-0 (जन्म के पहले 15 दिनों के भीतर) (IMM-2.1)।",
        "tenglish": "Puttinappudu vese teekalu: BCG (puttina ventane, 1 samvatsaram lopu), HepB-0 (puttina 24 gantala lopu), OPV-0 (modati 15 rojula lopu) (IMM-2.1).",
        "telugu_script": "పుట్టినప్పుడు వేసే టీకాలు: BCG (పుట్టిన వెంటనే, 1 ఏడాది లోపు), HepB-0 (పుట్టిన 24 గంటలలోపు), OPV-0 (మొదటి 15 రోజులలోపు) (IMM-2.1).",
    },
    "IMM-2.2": {
        "hinglish": "6 hafte: OPV-1, Penta-1, RVV-1, fIPV-1, PCV-1. 10 hafte: OPV-2, Penta-2, RVV-2. 14 hafte: OPV-3, Penta-3, RVV-3, fIPV-2, PCV-2. Penta/RVV/fIPV-1,2 sirf 1 saal tak; OPV 5 saal tak; agar 1 saal se pehle PCV laga ho to baaki 2 saal se pehle 2 mahine ke gap se dein (IMM-2.2).",
        "hindi_script": "6 सप्ताह: OPV-1, Penta-1, RVV-1, fIPV-1, PCV-1। 10 सप्ताह: OPV-2, Penta-2, RVV-2। 14 सप्ताह: OPV-3, Penta-3, RVV-3, fIPV-2, PCV-2। Penta/RVV 1 वर्ष तक व OPV 5 वर्ष तक दिए जाते हैं; PCV की शेष खुराक 2 वर्ष से पहले 2 महीने के अंतर पर पूरी करें (IMM-2.2)।",
        "tenglish": "6 varalu: OPV-1, Penta-1, RVV-1, fIPV-1, PCV-1. 10 varalu: OPV-2, Penta-2, RVV-2. 14 varalu: OPV-3, Penta-3, RVV-3, fIPV-2, PCV-2. Penta/RVV/fIPV-1,2 okka 1 year varake; OPV 5 years varaku ivvachu; PCV doses 2 years lopu 2 nelala gap tho complete cheyali (IMM-2.2).",
        "telugu_script": "6 వారాలు: OPV-1, Penta-1, RVV-1, fIPV-1, PCV-1. 10 వారాలు: OPV-2, Penta-2, RVV-2. 14 వారాలు: OPV-3, Penta-3, RVV-3, fIPV-2, PCV-2. Penta/RVV/fIPV-1,2 ఒక ఏడాది లోపే ఇస్తారు; OPV 5 ఏళ్ల వరకు, PCV 2 ఏళ్ల లోపు 2 నెలల గ్యాప్‌తో పూర్తి చేయాలి (IMM-2.2).",
    },
    "IMM-2.3": {
        "hinglish": "9 se 12 mahine par: MR-1 (5 saal tak de sakte hain), fIPV-3 (9 mahine par MR-1 ke saath), PCV booster (2 saal se pehle), aur Vitamin A 1st dose (1 lakh IU, 1 ml). JE sirf endemic zilon mein lagta hai (IMM-2.3).",
        "hindi_script": "9 से 12 महीने पर: MR-1 (5 वर्ष तक संभव), fIPV-3 (9 महीने पर MR-1 के साथ), PCV बूस्टर (2 वर्ष से पहले), और विटामिन A की 1ली खुराक (1 लाख IU, 1 ml)। JE केवल प्रभावित जिलों में लगता है (IMM-2.3)।",
        "tenglish": "9–12 nelalaku: MR-1 (5 years varaku ivvachu), fIPV-3 (9 nelala daggara MR-1 tho), PCV booster (2 years lopu), mariyu Vitamin A 1st dose (1 lakh IU, 1 ml). JE vaccine ikkada avasaram ledu (IMM-2.3).",
        "telugu_script": "9–12 నెలలకు: MR-1 (5 ఏళ్ల వరకు వేయవచ్చు), fIPV-3 (9 నెలల వద్ద MR-1 తో పాటు), PCV బూస్టర్ (2 ఏళ్ల లోపు), మరియు విటమిన్ A మొదటి డోసు (1 లక్ష IU, 1 ml) ఇవ్వాలి (IMM-2.3).",
    },
    "IMM-2.4": {
        "hinglish": "16–24 mahine par: MR-2, DPT-B1 aur OPV-B (OPV-3/Penta-3 ke kam se kam 6 mahine baad; DPT 7 saal tak). Vitamin A 2nd dose (2 lakh IU, 2 ml) 16–18 mahine par, phir har 6 mahine mein 5 saal tak (kul 9 doses). Missed fIPV-3 16–23 mahine par MR-2 ke saath de sakte hain; Chandrapuri mein JE nahi lagta (IMM-2.4).",
        "hindi_script": "16–24 महीने पर: MR-2, DPT-B1 व OPV-B (OPV-3/Penta-3 के कम से कम 6 महीने बाद; DPT 7 वर्ष तक)। विटामिन A की 2री खुराक (2 लाख IU, 2 ml) 16–18 महीने पर, फिर हर 6 महीने में 5 वर्ष तक (कुल 9 खुराकें)। छूटा हुआ fIPV-3 16–23 महीने में दे सकते हैं; चंद्रापुरी में JE नहीं लगता (IMM-2.4)।",
        "tenglish": "16–24 nelalaku: MR-2, DPT-B1, OPV-B (OPV-3/Penta-3 taruvata kanisam 6 nelalaku; DPT 7 years varaku). Vitamin A 2nd dose (2 lakh IU, 2 ml) 16–18 nelalaku, taruvata 5 years varaku prati 6 nelalaku (mottham 9 doses). Chandrapuri lo JE teeka ledu (IMM-2.4).",
        "telugu_script": "16–24 నెలలకు: MR-2, DPT-B1, OPV-B (OPV-3/Penta-3 తర్వాత కనీసం 6 నెలలకు; DPT 7 ఏళ్ల వరకు). విటమిన్ A 2వ డోసు (2 లక్షల IU, 2 ml) 16–18 నెలలకు, తర్వాత 5 ఏళ్ల వరకు ప్రతి 6 నెలలకు (మొత్తం 9 డోసులు) ఇస్తారు. చంద్రాపురిలో JE టీకా లేదు (IMM-2.4).",
    },
    "IMM-2.5": {
        "hinglish": "Bade bachchon ke teeke: DPT booster-2 (5–6 saal par), Td (10 saal aur 16 saal par). HPV vaccine: 14 saal poora karne wali (15 se kam umar) ladkiyon ko single dose (28 February 2026 se shuru, U-WIN par darj) (IMM-2.5).",
        "hindi_script": "बड़े बच्चों के टीके: DPT बूस्टर-2 (5–6 वर्ष पर), Td (10 वर्ष और 16 वर्ष पर)। HPV टीका: 14 वर्ष पूरी कर चुकी (15 से कम) लड़कियों को सिंगल डोज़ (28 फरवरी 2026 से शुरू, U-WIN पर दर्ज) (IMM-2.5)।",
        "tenglish": "Pedda pillala teekalu: DPT booster-2 (5–6 years), Td (10 years mariyu 16 years). HPV vaccine: 14 years purti chesina (15 lopu) ammayilaku single dose (28 February 2026 nundi, U-WIN lo register cheyali) (IMM-2.5).",
        "telugu_script": "పెద్ద పిల్లల టీకాలు: DPT బూస్టర్-2 (5–6 ఏళ్లకు), Td (10 ఏళ్లు, 16 ఏళ్లకు). HPV టీకా: 14 ఏళ్లు నిండి 15 ఏళ్ల లోపు బాలికలకు సింగిల్ డోసు (28 ఫిబ్రవరి 2026 నుండి, U-WIN లో నమోదు) (IMM-2.5).",
    },
    "IMM-2.6": {
        "hinglish": "Minimum gap niyam: Penta, OPV, RVV ke beech 4 hafte; PCV mein 2 mahine; fIPV mein 8 hafte; MR-1 se MR-2 mein 4 hafte; aur OPV-3/Penta-3 se booster ke beech 6 mahine ka gap zaroori hai (IMM-2.6).",
        "hindi_script": "न्यूनतम अंतर नियम: Penta, OPV, RVV के बीच 4 सप्ताह; PCV में 2 महीने; fIPV में 8 सप्ताह; MR-1 से MR-2 में 4 सप्ताह; और OPV-3/Penta-3 से बूस्टर के बीच 6 महीने का अंतर ज़रूरी है (IMM-2.6)।",
        "tenglish": "Minimum gap rules: Penta, OPV, RVV madhya 4 varalu; PCV lo 2 nelalu; fIPV lo 8 varalu; MR-1 nundi MR-2 ku 4 varalu; OPV-3/Penta-3 nundi booster ku 6 nelala gap undali (IMM-2.6).",
        "telugu_script": "కనీస గ్యాప్ నియమాలు: Penta, OPV, RVV మధ్య 4 వారాలు; PCV లో 2 నెలలు; fIPV లో 8 వారాలు; MR-1 నుండి MR-2 కు 4 వారాలు; OPV-3/Penta-3 నుండి బూస్టర్‌కు 6 నెలల గ్యాప్ ఉండాలి (IMM-2.6).",
    },
    "IMM-3.1": {
        "hinglish": "Teeke ki jagah dard/sujan/laali aur halka bukhar aam baat hai (thande kapde se sek karein); BCG par chhoti phodi bankar daag chhootna normal hai; MR ke baad 5–15% mein halka bukhar/rash ho sakta hai. Par 2 mahine se chhote shishu mein koi bhi bukhar danger sign hai (ESC-4.3) (IMM-3.1).",
        "hindi_script": "टीके की जगह दर्द/सूजन और हल्का बुखार सामान्य है (ठंडे कपड़े से सेकें); BCG पर छोटा घाव बनकर निशान छूटना सामान्य है; MR के बाद 5–15% में हल्का बुखार/दाने हो सकते हैं। पर 2 महीने से छोटे शिशु में कोई भी बुखार खतरे का संकेत है (ESC-4.3) (IMM-3.1)।",
        "tenglish": "Teeka vesina chota noppi/vaapu mariyu chinna jwaram sahajam (challa battatho thudavandi); BCG machha raavadam normal. Kani 2 nelala kanna chinna biddaku ye jwaramaina danger sign (ESC-4.3) (IMM-3.1).",
        "telugu_script": "టీకా వేసిన చోట నొప్పి/వాపు, తేలికపాటి జ్వరం సాధారణం (చల్లటి గుడ్డతో తుడవండి); BCG తర్వాత మచ్చ రావడం సహజం. కానీ 2 నెలల లోపు శిశువుకు ఏ జ్వరమైనా ప్రమాద సంకేతం (ESC-4.3) (IMM-3.1).",
    },
    "IMM-3.2": {
        "hinglish": "Teeke ke baad tej bukhar, allergy, jhatke (convulsions), lagatar rona, shishu ka dheela/behosh hona, saans mein dikkat, chehre par sujan ya bada phoda ho to turant ANM ko report karein aur gambhir lakshan par turant refer karein (IMM-3.2, ESC-5.6).",
        "hindi_script": "टीके के बाद तेज बुखार, एलर्जी, झटके, लगातार रोना, बच्चे का ढीला/बेहोश होना, सांस में कठिनाई, चेहरे पर सूजन या बड़ा फोड़ा हो तो तुरंत ANM को बताएं और गंभीर लक्षण पर तुरंत रेफर करें (IMM-3.2, ESC-5.6)।",
        "tenglish": "Teeka taruvata high fever, allergy, fits/murcha, aapakunda edavadam, bidda spruha lekapovadam, aayasam leda mukham vaapu unte ventane ANM ku cheppi refer cheyandi (IMM-3.2, ESC-5.6).",
        "telugu_script": "టీకా తర్వాత అధిక జ్వరం, అలర్జీ, మూర్ఛలు, ఆగకుండా ఏడవడం, శిశువు స్పృహ కోల్పోవడం, శ్వాస ఇబ్బంది లేదా ముఖం వాపు ఉంటే వెంటనే ANM కి చెప్పి ఆసుపత్రికి రిఫర్ చేయండి (IMM-3.2, ESC-5.6).",
    },
    "IMM-4.1": {
        "hinglish": "Pregnancy mein Td: Td-1 registration par jaldi, Td-2 uske 4 hafte baad (preferable 36 hafte se pehle). Agar pichhle 3 saal mein 2 TT/Td mile hon to sirf 1 Td-Booster dein. 2018 se TT ki jagah Td hai; purane TT valid hain (IMM-4.1).",
        "hindi_script": "गर्भावस्था में Td: Td-1 पंजीकरण पर जल्दी, Td-2 उसके 4 सप्ताह बाद (अधिमानतः 36 सप्ताह से पहले)। यदि पिछले 3 वर्षों में 2 TT/Td लगे हों तो केवल 1 Td-बूस्टर दें। 2018 से TT की जगह Td लागू है; पुराने TT मान्य हैं (IMM-4.1)।",
        "tenglish": "Pregnancy lo Td: Td-1 registration appudu, Td-2 dani taruvata 4 varalaku (36 varala lopu) ivvali. Gatha 3 years lo 2 TT/Td doses unte okka Td-Booster matrame chalu. 2018 nundi TT badulu Td istunnaru (IMM-4.1).",
        "telugu_script": "గర్భధారణలో Td: Td-1 నమోదు సమయంలో, Td-2 దాని తర్వాత 4 వారాలకు (36 వారాల లోపు) ఇవ్వాలి. గత 3 ఏళ్లలో 2 TT/Td డోసులు ఉంటే ఒక Td-Booster మాత్రమే సరిపోతుంది. 2018 నుండి TT బదులు Td ఇస్తున్నారు (IMM-4.1).",
    },

    # ------------------------------------------------------------------ ESC (31)
    "ESC-1.1": {
        "hinglish": "Ek bhi danger sign ho to bina der kiye usi din turant refer karein: 108 (emergency) ya 102 (JSSK free transport) call karein, nazdeeki FRU / Chandrapuri District Hospital (newborn ke liye SNCU, SAM ke liye NRC) le jayein, ANM/MO ko phone karein aur MCP card saath le jayein (ESC-1.1).",
        "hindi_script": "एक भी खतरे का संकेत हो तो बिना देर किए उसी दिन तुरंत रेफर करें: 108 या 102 पर कॉल करें, नजदीकी FRU / चंद्रापुरी जिला अस्पताल (नवजात के लिए SNCU, SAM के लिए NRC) ले जाएं, ANM/MO को सूचित करें और MCP कार्ड साथ रखें (ESC-1.1)।",
        "tenglish": "Okka danger sign unna aalasyam cheyakunda ade roju ventane refer cheyandi: 108 (emergency) leda 102 (free transport) call cheyandi, daggaralo FRU / Chandrapuri District Hospital (SNCU/NRC) ku teesukellandi, ANM/MO ku phone chesi MCP card teeskellandi (ESC-1.1).",
        "telugu_script": "ఒక్క ప్రమాద సంకేతం ఉన్నా ఆలస్యం చేయకుండా అదే రోజు వెంటనే రిఫర్ చేయండి: 108 లేదా 102 కు కాల్ చేయండి, సమీప FRU / చంద్రాపురి జిల్లా ఆసుపత్రికి (SNCU/NRC) తీసుకువెళ్లండి, ANM/MO కి ఫోన్ చేసి MCP కార్డు వెంట తీసుకెళ్లండి (ESC-1.1).",
    },
    "ESC-1.2": {
        "hinglish": "Kisi bhi sawal mein sabse pehle danger signs check karein. Agar shak ho to danger sign maan kar refer karein — jhatka ya bleeding ruk bhi gaya ho tab bhi referral zaroori hai (ESC-1.2).",
        "hindi_script": "हमेशा सबसे पहले खतरे के संकेत जांचें। संदेह होने पर भी खतरे का संकेत मानकर रेफर करें — भले ही झटका या रक्तस्राव रुक गया हो, फिर भी रेफरल ज़रूरी है (ESC-1.2)।",
        "tenglish": "Modata danger signs check cheyandi. Anumanam unna refer cheyalsinde — fits leda raktasravam aagipoyina kuda hospital referral tappanisari (ESC-1.2).",
        "telugu_script": "మొదట ప్రమాద సంకేతాలను పరిశీలించండి. సందేహం ఉన్నా ప్రమాద సంకేతంగా భావించి రిఫర్ చేయండి — మూర్ఛలు లేదా రక్తస్రావం ఆగిపోయినా ఆసుపత్రికి పంపడం తప్పనిసరి (ESC-1.2).",
    },
    "ESC-1.3": {
        "hinglish": "Referral ki taiyari ke dauran: newborn ko maa ke skin-to-skin garm rakhein aur chus sake to doodh pilayein; low sugar wale jagrut vyakti ko turant cheeni/misri/toffee dein; behosh ya jhatke wale ko munh se kuch na dein (ESC-1.3).",
        "hindi_script": "रेफरल की तैयारी के दौरान: नवजात को मां से त्वचा-से-त्वचा चिपकाकर गर्म रखें और स्तनपान कराएं; कम शुगर वाले होश में व्यक्ति को तुरंत चीनी/मिश्री/टॉफी दें; बेहोश या झटके वाले को मुंह से कुछ न दें (ESC-1.3)।",
        "tenglish": "Hospital ku velle lope: puttina biddanu thalli skin-to-skin tho vechaga unchi paalu ivvandi; low sugar tho spruha lo unnavariki ventane chakkera/candy ivvandi; spruha leni variki leda fits lo notlo emi pettakudadu (ESC-1.3).",
        "telugu_script": "ఆసుపత్రికి వెళ్లే లోపు: నవజాత శిశువును తల్లి శరీరానికి ఆనించి (skin-to-skin) వెచ్చగా ఉంచి తల్లిపాలు పట్టండి; లో-షుగర్ ఉండి స్పృహలో ఉన్నవారికి చక్కెర/మిస్రి/టాఫీ ఇవ్వండి; స్పృహ లేని వారికి లేదా మూర్ఛల్లో నోటితో ఏమీ ఇవ్వకండి (ESC-1.3).",
    },
    "ESC-1.4": {
        "hinglish": "Saanp kaatna, zeher peena, jalna, gambhir chot, doobna, behoshi/chakkar, diabetes mein high reading/'HI' + ulti/behoshi, ya suicide ki baat — yeh sab jaanleva emergency hain: turant 108 call karein aur refer karein (ESC-1.4).",
        "hindi_script": "सांप काटना, जहर पीना, जलना, गंभीर चोट, डूबना, बेहोशी/भ्रम, शुगर की बहुत अधिक रीडिंग/'HI' + उल्टी/बेहोशी या आत्महत्या के विचार — ये सब जानलेवा आपातकाल हैं: तुरंत 108 कॉल करें और रेफर करें (ESC-1.4)।",
        "tenglish": "Paamu kaatu, visham taagadam, kaaladam, pedda gaayam, neetilo munagadam, spruha tappadam, sugar 'HI' + vanthulu, leda aatmahatya aalochana — ivanni pranaapaya emergency lu: ventane 108 call chesi hospital ku pampandi (ESC-1.4).",
        "telugu_script": "పాము కాటు, విషం తాగడం, కాలిన గాయాలు, తీవ్ర గాయం, నీటిలో మునగడం, స్పృహ తప్పడం, షుగర్ 'HI' + వాంతులు, లేదా ఆత్మహత్య ఆలోచన — ఇవన్నీ ప్రాణాపాయ అత్యవసరాలు: వెంటనే 108 కి కాల్ చేసి ఆసుపత్రికి పంపండి (ESC-1.4).",
    },
    "ESC-2.1": {
        "hinglish": "Pregnancy ke kisi bhi mahine (1st, 2nd ya 3rd trimester) mein yoni se koi bhi khoon aana ya delivery ke dauran zyada khoon behna danger sign hai (ESC-2.1).",
        "hindi_script": "गर्भावस्था के किसी भी समय (पहली, दूसरी या तीसरी तिमाही) में योनि से कोई भी रक्तस्राव या प्रसव के दौरान अधिक रक्तस्राव खतरे का संकेत है (ESC-2.1)।",
        "tenglish": "Garbhini mahilaku ye nelalo aina (1st, 2nd leda 3rd trimester) yoni nundi raktasravam avvadam leda prasavam lo ekkuva bleeding avvadam danger sign (ESC-2.1).",
        "telugu_script": "గర్భిణీ మహిళకు ఏ నెలలోనైనా (1వ, 2వ లేదా 3వ త్రైమాసికం) యోని నుండి రక్తస్రావం కావడం లేదా ప్రసవ సమయంలో అధిక రక్తస్రావం ప్రమాద సంకేతం (ESC-2.1).",
    },
    "ESC-2.2": {
        "hinglish": "Garbhavati mahila ko jhatke (fits / convulsions) aana ya behosh hona eclampsia ka danger sign hai — turant refer karein (ESC-2.2).",
        "hindi_script": "गर्भवती महिला को झटके (फिट्स) आना या बेहोश होना एक्लम्पसिया का खतरे का संकेत है — तुरंत रेफर करें (ESC-2.2)।",
        "tenglish": "Garbhini mahilaku murcha (fits / convulsions) raavadam leda spruha tappadam (eclampsia avakasham) danger sign — ventane refer cheyandi (ESC-2.2).",
        "telugu_script": "గర్భిణీ మహిళకు మూర్ఛలు (ఫిట్స్) రావడం లేదా స్పృహ తప్పడం (ఎక్లాంప్సియా) ప్రమాద సంకేతం — వెంటనే రిఫర్ చేయండి (ESC-2.2).",
    },
    "ESC-2.3": {
        "hinglish": "Garbhavati mein BP 140/90 ya usse zyada hona (ANC-4.1), ya tej sar dard, dhundhla dikhna, chehre/haath ya poore shareer mein sujan, aur high BP ke saath peshab kam hona pre-eclampsia ke danger signs hain (ESC-2.3).",
        "hindi_script": "गर्भवती में BP 140/90 या अधिक (ANC-4.1), या तेज सिरदर्द, धुंधला दिखना, चेहरे/हाथ या पूरे शरीर में सूजन, और हाई BP के साथ कम पेशाब आना प्री-एक्लम्पसिया के खतरे के संकेत हैं (ESC-2.3)।",
        "tenglish": "Garbhini lo BP 140/90 leda ekkuva undadam (ANC-4.1), leda tivra thala noppi, chupu masaka, mukham/chethulu/shareeram mottham vaapu, urine taggadam pre-eclampsia danger signs (ESC-2.3).",
        "telugu_script": "గర్భిణిలో BP 140/90 లేదా ఎక్కువ ఉండటం (ANC-4.1), లేదా తీవ్ర తలనొప్పి, చూపు మసకబారడం, ముఖం/చేతులు లేదా శరీరం మొత్తం వాపు, మూత్రం తగ్గడం ప్రీ-ఎక్లాంప్సియా ప్రమాద సంకేతాలు (ESC-2.3).",
    },
    "ESC-2.4": {
        "hinglish": "Pregnancy mein ya delivery ke 1 mahine ke andar tej bukhar — temperature 38 °C (100.4 °F) se zyada hona danger sign hai (ESC-2.4).",
        "hindi_script": "गर्भावस्था में या प्रसव के 1 महीने के भीतर तेज बुखार — तापमान 38 °C (100.4 °F) से अधिक होना खतरे का संकेत है (ESC-2.4)।",
        "tenglish": "Pregnancy lo leda prasavam taruvata 1 nela lopu high fever — temperature 38 °C (100.4 °F) kanna ekkuva undadam danger sign (ESC-2.4).",
        "telugu_script": "గర్భధారణలో లేదా ప్రసవం తర్వాత 1 నెల లోపు అధిక జ్వరం — ఉష్ణోగ్రత 38 °C (100.4 °F) కంటే ఎక్కువ ఉండటం ప్రమాద సంకేతం (ESC-2.4).",
    },
    "ESC-2.5": {
        "hinglish": "Hb 7 g/dL se kam hona (severe anaemia), gambhir peelapan, ya aaram mein bhi tej/mushkil saans chalna pregnancy mein danger sign hai (ESC-2.5).",
        "hindi_script": "Hb 7 g/dL से कम होना (गंभीर एनीमिया), अत्यधिक पीलापन, या आराम की स्थिति में भी तेज/कठिन सांस चलना गर्भावस्था में खतरे का संकेत है (ESC-2.5)।",
        "tenglish": "Hb 7 g/dL kanna takkuva (severe anaemia), chala pallaga undadam, leda rest lo unna kuda vegamga/kashtamga swasa teeskodam danger sign (ESC-2.5).",
        "telugu_script": "Hb 7 g/dL కంటే తక్కువ (తీవ్ర రక్తహీనత), తీవ్ర పాలిపోవడం, లేదా విశ్రాంతిలో కూడా వేగంగా/కష్టంగా శ్వాస తీసుకోవడం ప్రమాద సంకేతం (ESC-2.5).",
    },
    "ESC-2.6": {
        "hinglish": "Pregnancy mein lagatar tej pet dard hona, ya itni zyada ulti hona ki munh se kuch bhi na tik sake — danger sign hai (ESC-2.6).",
        "hindi_script": "गर्भावस्था में लगातार तेज पेट दर्द होना, या इतनी अधिक उल्टी होना कि मुंह से कुछ भी न टिक सके — खतरे का संकेत है (ESC-2.6)।",
        "tenglish": "Garbhiniki aapakunda tivra kadupu noppi raavadam, leda notitho emi taagaleka/thinaleka ekkuva vanthulu avvadam danger sign (ESC-2.6).",
        "telugu_script": "గర్భిణికి ఆగకుండా తీవ్ర కడుపునొప్పి రావడం, లేదా నోటితో ఏమీ నిలవకుండా అధిక వాంతులు కావడం ప్రమాద సంకేతం (ESC-2.6).",
    },
    "ESC-2.7": {
        "hinglish": "Pet mein bachche ki halchal (foetal movements) pehle se kam hona ya bilkul band ho jaana danger sign hai (ESC-2.7).",
        "hindi_script": "गर्भ में बच्चे की हलचल (भ्रूण की गति) कम हो जाना या बिल्कुल बंद हो जाना खतरे का संकेत है (ESC-2.7)।",
        "tenglish": "Kadupu lo bidda kadalikalu taggipovadam leda asalu kadalakapovadam danger sign (ESC-2.7).",
        "telugu_script": "కడుపులోని బిడ్డ కదలికలు తగ్గిపోవడం లేదా పూర్తిగా ఆగిపోవడం ప్రమాద సంకేతం (ESC-2.7).",
    },
    "ESC-2.8": {
        "hinglish": "Dard ke bina paani ki thaili phatna (ya 37 hafte se pehle), 12 ghante se zyada dard chalna, thaili phate 18 ghante se zyada hona, galat position (haath/pair/naal aage aana), judwa, bachche ke 30 minute baad bhi naal (placenta) na nikalna, ya badbudar sraav danger sign hai (ESC-2.8).",
        "hindi_script": "प्रसव पीड़ा के बिना पानी की थैली फटना (या 37 सप्ताह से पहले), 12 घंटे से अधिक प्रसव पीड़ा, थैली फटे 18 घंटे से अधिक, गलत स्थिति (हाथ/पैर/नाल आगे), जुड़वा, 30 मिनट में नाल न निकलना, या बदबूदार स्राव खतरे के संकेत हैं (ESC-2.8)।",
        "tenglish": "Noppulu lekunda neeti sanchi pagalatam (leda 37 varala mundu), 12 gantala kanna ekkuva prasava noppulu, sanchi pagili 18 gantalu daatadam, cheyi/kaalu mundu raavadam, 30 nimishalalo maayu (placenta) bayataku rakapovadam, leda durvasana discharge danger signs (ESC-2.8).",
        "telugu_script": "నొప్పులు లేకుండా నీటి సంచి పగలడం (లేదా 37 వారాల ముందే), 12 గంటల కంటే ఎక్కువ నొప్పులు, సంచి పగిలి 18 గంటలు దాటడం, చెయ్యి/కాలు ముందు రావడం, 30 నిమిషాల్లో మాయ రాకపోవడం, దుర్వాసనతో స్రావం ప్రమాద సంకేతాలు (ESC-2.8).",
    },
    "ESC-3.1": {
        "hinglish": "Delivery ke baad tez khoon behna: 5 minute se kam mein pad bheeg jaana, ya din mein 5 se zyada pad badalna danger sign hai (ESC-3.1).",
        "hindi_script": "प्रसव के बाद भारी रक्तस्राव: 5 मिनट से कम समय में पैड भीग जाना, या दिन में 5 से अधिक पैड बदलना खतरे का संकेत है (ESC-3.1)।",
        "tenglish": "Prasavam taruvata ekkuva raktasravam: 5 nimishala lopu pad tadipovadam leda rojulo 5 kanna ekkuva pads marchadam danger sign (ESC-3.1).",
        "telugu_script": "ప్రసవం తర్వాత అధిక రక్తస్రావం: 5 నిమిషాలలోపే ప్యాడ్ తడిసిపోవడం లేదా రోజులో 5 కంటే ఎక్కువ ప్యాడ్లు మార్చడం ప్రమాద సంకేతం (ESC-3.1).",
    },
    "ESC-3.2": {
        "hinglish": "Delivery ke 1 mahine ke andar tej bukhar (38 °C se zyada) ya bukhar ke saath badbudar sraav hona danger sign hai (ESC-3.2).",
        "hindi_script": "प्रसव के 1 महीने के भीतर तेज बुखार (38 °C से अधिक) या बुखार के साथ बदबूदार स्राव होना खतरे का संकेत है (ESC-3.2)।",
        "tenglish": "Prasavam taruvata 1 nela lopu 38 °C kanna ekkuva jwaram leda jwaram tho paatu durvasana discharge avvadam danger sign (ESC-3.2).",
        "telugu_script": "ప్రసవం తర్వాత 1 నెల లోపు 38 °C కంటే ఎక్కువ జ్వరం లేదా జ్వరంతో పాటు దుర్వాసనతో స్రావం రావడం ప్రమాద సంకేతం (ESC-3.2).",
    },
    "ESC-3.3": {
        "hinglish": "Delivery ke baad jhatke (fits), ajeeb bolna ya vyavahar karna, behosh hona, ya dhundhlepan ke saath tej sar dard danger sign hai (ESC-3.3).",
        "hindi_script": "प्रसव के बाद झटके, असामान्य बोलना या व्यवहार, बेहोशी, या धुंधला दिखने के साथ तेज सिरदर्द खतरे का संकेत है (ESC-3.3)।",
        "tenglish": "Prasavam taruvata fits/murcha, vichitranga matladadam/pravarthinchadam, spruha tappadam, leda chupu masaka tho tivra thala noppi danger sign (ESC-3.3).",
        "telugu_script": "ప్రసవం తర్వాత మూర్ఛలు, అసాధారణంగా మాట్లాడటం/ప్రవర్తించడం, స్పృహ తప్పడం, లేదా చూపు మసకబారడంతో తీవ్ర తలనొప్పి ప్రమాద సంకేతం (ESC-3.3).",
    },
    "ESC-3.4": {
        "hinglish": "Delivery ke 42 din ke andar tej/mushkil saans, aaram mein saans phoolna, gambhir peelapan, ya lagatar tej pet dard danger sign hai (ESC-3.4).",
        "hindi_script": "प्रसव के 42 दिनों के भीतर तेज/कठिन सांस, आराम में सांस फूलना, गंभीर पीलापन या लगातार तेज पेट दर्द खतरे का संकेत है (ESC-3.4)।",
        "tenglish": "Prasavam taruvata 42 rojula lopu aayasam / kashtamaina swasa, chala pallaga avvadam (severe anaemia), leda aapakunda tivra kadupu noppi danger sign (ESC-3.4).",
        "telugu_script": "ప్రసవం తర్వాత 42 రోజులలోపు వేగమైన/కష్టమైన శ్వాస, తీవ్ర పాలిపోవడం, లేదా ఆగకుండా తీవ్ర కడుపునొప్పి ప్రమాద సంకేతం (ESC-3.4).",
    },
    "ESC-4.1": {
        "hinglish": "Newborn danger signs: doodh kam peena ya bilkul na chus paana, rona dheema ya band hona, haath-pair dheele padna, sust/behosh rehna, ya jhatke aana (ESC-4.1).",
        "hindi_script": "नवजात में खतरे के संकेत: स्तनपान कम या बंद करना, रोना धीमा या बंद होना, अंग ढीले पड़ना, सुस्त/बेहोश रहना, या झटके आना (ESC-4.1)।",
        "tenglish": "Puttina bidda danger signs: paalu taagakapovadam / cheekalekapovadam, edupu taggadam, kaallu chethulu dull ga padipovadam, spruha lekapovadam, leda fits raavadam (ESC-4.1).",
        "telugu_script": "నవజాత శిశువులో ప్రమాద సంకేతాలు: పాలు తాగకపోవడం/చీకలేకపోవడం, ఏడుపు తగ్గడం/ఆగిపోవడం, అవయవాలు నీరసపడిపోవడం, స్పృహ లేకపోవడం లేదా మూర్ఛలు రావడం (ESC-4.1).",
    },
    "ESC-4.2": {
        "hinglish": "Newborn mein saans: 1 minute mein 60 ya usse zyada saans chalna, pasli chalna (chest indrawing), saans mein dikkat, ya jeebh-honth neele padna danger sign hai (ESC-4.2).",
        "hindi_script": "नवजात में सांस: 1 मिनट में 60 या अधिक सांस चलना, पसली धंसना (चेस्ट इनड्रॉइंग), सांस लेने में कठिनाई, या जीभ-होंठ नीले पड़ना खतरे का संकेत है (ESC-4.2)।",
        "tenglish": "Puttina bidda swasa: nimishaniki 60 leda ekkuva sarlu swasa, pakkelukalu lopaliki gunjadam (chest indrawing), aayasam, leda naaluka/pedavulu neelanga maradam danger sign (ESC-4.2).",
        "telugu_script": "నవజాత శిశువులో శ్వాస: నిమిషానికి 60 లేదా అంతకంటే ఎక్కువ సార్లు శ్వాస, పక్కటెముకలు లోపలికి గుంజడం (chest indrawing), శ్వాస ఇబ్బంది, లేదా నాలుక/పెదవులు నీలంగా మారడం ప్రమాద సంకేతం (ESC-4.2).",
    },
    "ESC-4.3": {
        "hinglish": "Newborn ka taapman: shareer garam hona ya thermometer par 99 °F (37.2 °C) se zyada bukhar, YA thanda padna / 95.9 °F (35.5 °C) se kam hona danger sign hai (ESC-4.3).",
        "hindi_script": "नवजात का तापमान: शरीर गर्म या थर्मामीटर पर 99 °F (37.2 °C) से अधिक बुखार, या ठंडा पड़ना / 95.9 °F (35.5 °C) से कम होना खतरे का संकेत है (ESC-4.3)।",
        "tenglish": "Puttina biddaku 99 °F (37.2 °C) kanna ekkuva jwaram undadam, LEDA chala challaga avvadam / 95.9 °F (35.5 °C) kanna takkuva undadam danger sign (ESC-4.3).",
        "telugu_script": "నవజాత శిశువుకు 99 °F (37.2 °C) కంటే ఎక్కువ జ్వరం ఉండటం, లేదా శరీరం చల్లబడటం / 95.9 °F (35.5 °C) కంటే తక్కువగా ఉండటం ప్రమాద సంకేతం (ESC-4.3).",
    },
    "ESC-4.4": {
        "hinglish": "Newborn ke anya danger signs: naabhi mein peeb/laali ya khoon, 10 ya zyada phode, pehle din piliya ya 14 din baad bhi piliya/peeli hatheli-talwe, phoola pet ya baar-baar ulti, potty mein khoon, ya wajan 1.8 kg se kam (SNCU refer) (ESC-4.4).",
        "hindi_script": "नवजात के अन्य खतरे के संकेत: नाभि में मवाद/लाली/खून, 10 या अधिक फोड़े, पहले दिन पीलिया या पीली हथेली-तलवे या 14 दिन बाद भी पीलिया, फूला पेट या बार-बार उल्टी, मल में खून, या वजन 1.8 kg से कम (SNCU रेफर) (ESC-4.4)।",
        "tenglish": "Puttina biddalo mariyu danger signs: boddu lo cheemu/erupu/raktam, 10 leda ekkuva kurupulu, modati roje kaamerlu leda arachethulu pasupu, kadupu ubbadam / vanthulu, malam lo raktam, leda baruvu 1.8 kg kanna takkuva (SNCU ku refer) (ESC-4.4).",
        "telugu_script": "నవజాత శిశువులో ఇతర ప్రమాద సంకేతాలు: బొడ్డు వద్ద చీము/ఎరుపు/రక్తం, 10 లేదా అంతకంటే ఎక్కువ కురుపులు, మొదటి రోజే కామెర్లు లేదా అరచేతులు పసుపుగా ఉండటం, కడుపు ఉబ్బడం/వాంతులు, మలంలో రక్తం, లేదా బరువు 1.8 kg కంటే తక్కువ (SNCU కి రిఫర్) (ESC-4.4).",
    },
    "ESC-5.1": {
        "hinglish": "Bachche ke general danger signs: kuch pi ya doodh na paana, har cheez ulti kar dena, jhatke aana, ya sust/behosh hona — turant refer karein (ESC-5.1).",
        "hindi_script": "बच्चे में सामान्य खतरे के संकेत: कुछ पी या स्तनपान न कर पाना, हर चीज़ उल्टी कर देना, झटके आना, या सुस्त/बेहोश रहना — तुरंत रेफर करें (ESC-5.1)।",
        "tenglish": "Pillalo general danger signs: emi taagalekapovadam / paalu taagakapovadam, thinnadi motham vanthi cheyadam, fits raavadam, leda spruha tappadam — ventane refer cheyandi (ESC-5.1).",
        "telugu_script": "పిల్లల్లో సాధారణ ప్రమాద సంకేతాలు: ఏమీ తాగలేకపోవడం/పాలు తాగకపోవడం, తిన్నదంతా వాంతి చేసుకోవడం, మూర్ఛలు రావడం, లేదా నీరసంగా/స్పృహ లేకుండా ఉండటం — వెంటనే రిఫర్ చేయండి (ESC-5.1).",
    },
    "ESC-5.2": {
        "hinglish": "Khansi/saans ke saath tej saans (2–12 mahine mein 50/min ya zyada; 12 mahine–5 saal mein 40/min ya zyada), pasli chalna (chest indrawing), ya shant bachche mein stridor (gale se awaaz) ho to turant refer karein (ESC-5.2).",
        "hindi_script": "खांसी के साथ तेज सांस (2–12 महीने में 50/मिनट या अधिक; 12 महीने–5 वर्ष में 40/मिनट या अधिक), पसली धंसना, या शांत बच्चे में स्ट्राइडर (घरघराहट) हो तो तुरंत रेफर करें (ESC-5.2)।",
        "tenglish": "Daggu tho paatu vegamaina swasa (2–12 nelalalo 50/min+; 12 nelalu–5 years lo 40/min+), chest indrawing, leda shantanga unna biddalo stridor shabdam unte ventane refer cheyandi (ESC-5.2).",
        "telugu_script": "దగ్గుతో పాటు వేగవంతమైన శ్వాస (2–12 నెలల్లో 50/నిమిషం+; 12 నెలలు–5 ఏళ్లలో 40/నిమిషం+), పక్కటెముకలు గుంజడం, లేదా ప్రశాంతంగా ఉన్నప్పుడు స్ట్రైడర్ శబ్దం ఉంటే వెంటనే రిఫర్ చేయండి (ESC-5.2).",
    },
    "ESC-5.3": {
        "hinglish": "Dast ke danger signs: severe dehydration (sust/behosh, dhansi aankhein, na pi paana, skin pinch 2 second se zyada mein wapas aana), potty mein khoon, 14 din ya zyada se dast, ya SAM bachche ko dast (NRC refer) (ESC-5.3).",
        "hindi_script": "दस्त में खतरे के संकेत: गंभीर निर्जलीकरण (सुस्त/बेहोश, धंसी आंखें, पी न पाना, त्वचा 2 सेकंड से अधिक में वापस आना), मल में खून, 14 दिन या अधिक से दस्त, या गंभीर कुपोषित बच्चे को दस्त (ESC-5.3)।",
        "tenglish": "Virechanala danger signs: severe dehydration (spruha lekapovadam, lothukupoyina kallu, taagalekapovadam, charmaam pinch 2 seconds kanna late avvadam), malam lo raktam, 14+ rojulu virechanalu, leda SAM biddaku virechanalu (ESC-5.3).",
        "telugu_script": "విరేచనాల్లో ప్రమాద సంకేతాలు: తీవ్ర డీహైడ్రేషన్ (స్పృహ లేకపోవడం, కళ్లు లోతుకు పోవడం, తాగలేకపోవడం, చర్మం 2 సెకన్ల కంటే ఆలస్యంగా వెనక్కి వెళ్లడం), మలంలో రక్తం, 14+ రోజులు విరేచనాలు, లేదా SAM బిడ్డకు విరేచనాలు (ESC-5.3).",
    },
    "ESC-5.4": {
        "hinglish": "Bukhar ke saath koi general danger sign (ESC-5.1) ya gardan mein akad (stiff neck), ya rozana 7 din se zyada bukhar hona danger sign hai (ESC-5.4).",
        "hindi_script": "बुखार के साथ कोई सामान्य खतरे का संकेत (ESC-5.1) या गर्दन में अकड़न, या लगातार 7 दिनों से अधिक बुखार रहना खतरे का संकेत है (ESC-5.4)।",
        "tenglish": "Jwaram tho paatu general danger signs (ESC-5.1) leda meda pattukupovadam (stiff neck), leda 7 rojula kanna ekkuva roju jwaram undadam danger sign (ESC-5.4).",
        "telugu_script": "జ్వరంతో పాటు ఏదైనా సాధారణ ప్రమాద సంకేతం (ESC-5.1), మెడ బిగుసుకుపోవడం, లేదా 7 రోజుల కంటే ఎక్కువగా రోజూ జ్వరం ఉండటం ప్రమాద సంకేతం (ESC-5.4).",
    },
    "ESC-5.5": {
        "hinglish": "Dono pairon mein sujan (oedema) ya SAM (MUAC < 11.5 cm) ke saath bhookh na lagna, gambhir dublapan, peelapan, susti, chidchidapan, saans ki dikkat ya dehydration ho to NRC refer karein. 6 mahine se chhote shishu mein oedema/dublapan/doodh na chus paana ho to bhi turant refer karein (ESC-5.5).",
        "hindi_script": "दोनों पैरों में सूजन या SAM (MUAC < 11.5 cm) के साथ भूख न लगना, गंभीर दुबलापन, पीलापन, सुस्ती, सांस की तकलीफ या निर्जलीकरण हो तो तुरंत NRC रेफर करें। 6 महीने से छोटे शिशु में सूजन/दुबलापन/कमज़ोरी हो तो भी तुरंत रेफर करें (ESC-5.5)।",
        "tenglish": "Rendu paadala vaapu leda SAM (MUAC < 11.5 cm) tho aakali lekapovadam, chala sannaga undadam, palladanam, neerasam, aayasam leda dehydration unte ventane NRC refer cheyandi. 6 nelala lopu biddaku vaapu/cheekalekapovadam unna ventane refer cheyandi (ESC-5.5).",
        "telugu_script": "రెండు పాదాల వాపు లేదా SAM (MUAC < 11.5 cm) తో ఆకలి లేకపోవడం, తీవ్రంగా సన్నబడటం, పాలిపోవడం, నీరసం, శ్వాస ఇబ్బంది లేదా డీహైడ్రేషన్ ఉంటే వెంటనే NRC కి రిఫర్ చేయండి. 6 నెలల లోపు బిడ్డలో వాపు/చీకలేకపోవడం ఉన్నా వెంటనే రిఫర్ చేయండి (ESC-5.5).",
    },
    "ESC-5.6": {
        "hinglish": "Teeke ke baad jhatke, saans mein dikkat, chehre par sujan, bachche ka dheela/behosh hona, ya lagatar rona ho to turant refer karein aur ANM ko batayein (ESC-5.6, IMM-3.2).",
        "hindi_script": "टीके के बाद झटके, सांस में कठिनाई, चेहरे पर सूजन, बच्चे का ढीला/बेहोश होना या लगातार रोना हो तो तुरंत रेफर करें और ANM को सूचित करें (ESC-5.6, IMM-3.2)।",
        "tenglish": "Teeka taruvata fits/murcha, aayasam, mukham vaapu, bidda spruha lekapovadam leda aapakunda edupu unte ventane refer chesi ANM ku cheppandi (ESC-5.6, IMM-3.2).",
        "telugu_script": "టీకా తర్వాత మూర్ఛలు, శ్వాస ఇబ్బంది, ముఖం వాపు, శిశువు స్పృహ తప్పడం లేదా ఆగకుండా ఏడవడం ఉంటే వెంటనే రిఫర్ చేసి ANM కి చెప్పండి (ESC-5.6, IMM-3.2).",
    },
    "ESC-5.7": {
        "hinglish": "Bachche ki hatheli ka bahut zyada peela ya safed dikhna (severe palmar pallor) gambhir anaemia ka danger sign hai (ESC-5.7).",
        "hindi_script": "बच्चे की हथेली का बहुत अधिक पीला या सफेद दिखना गंभीर एनीमिया का खतरे का संकेत है (ESC-5.7)।",
        "tenglish": "Bidda arachethulu chala pallaga leda tellaga kanipinchadam (severe palmar pallor) severe anaemia danger sign (ESC-5.7).",
        "telugu_script": "బిడ్డ అరచేతులు చాలా పాలిపోయి లేదా తెల్లగా కనిపించడం (తీవ్ర రక్తహీనత) ప్రమాద సంకేతం (ESC-5.7).",
    },
    "ESC-6.1": {
        "hinglish": "Chhati ke beech dard/dabav/jakdan — khaaskar paseena, saans phoolna, ulti/matli, ya jabde/gardan/baanh/kandhe/peeth mein dard, ya behoshi — heart attack ke lakshan hain: 108 call karein aur turant CHC/hospital refer karein; dard kam hone ka intezaar na karein (ESC-6.1).",
        "hindi_script": "सीने के बीच दर्द/दबाव/जकड़न — खासकर पसीना, सांस फूलना, जी मिचलाना, या जबड़े/गर्दन/बांह/कंधे/पीठ में दर्द या बेहोशी — हार्ट अटैक के लक्षण हैं: तुरंत 108 कॉल कर CHC/अस्पताल रेफर करें (ESC-6.1)।",
        "tenglish": "Gunde / chathi madhya noppi/baruvu/pattukonadam — mukhyamga chematalu, aayasam, davada/meda/cheyi/bhujam ku noppi paakadam leda spruha tappadam — heart attack lakshanalu: ventane 108 call chesi CHC/hospital ku refer cheyandi (ESC-6.1).",
        "telugu_script": "ఛాతీ మధ్యలో నొప్పి/బరువు/బిగుతు — ముఖ్యంగా చెమటలు, ఆయాసం, దవడ/మెడ/చేయి/భుజానికి నొప్పి పాకడం లేదా స్పృహ తప్పడం — హార్ట్ ఎటాక్ లక్షణాలు: వెంటనే 108 కు కాల్ చేసి CHC/ఆసుపత్రికి రిఫర్ చేయండి (ESC-6.1).",
    },
    "ESC-6.2": {
        "hinglish": "Achanak chehre/baanh/pair ke ek taraf kamzori, sunnpan ya lakwa, bolne mein dikkat, aankhon se kam dikhna, chakkar/girna, ya achanak tej sar dard / behoshi stroke (BE FAST) ke lakshan hain — turant refer karein (ESC-6.2).",
        "hindi_script": "अचानक चेहरे/बांह/पैर के एक ओर कमज़ोरी/सुन्नपन/लकवा, बोलने में कठिनाई, दृष्टि कम होना, चक्कर/गिरना या अचानक तेज सिरदर्द/बेहोशी स्ट्रोक (BE FAST) के लक्षण हैं — तुरंत रेफर करें (ESC-6.2)।",
        "tenglish": "Hathatga mukham/cheyi/kaalu okavaipu balahinatha/timmiri/pakshavatham, maata tappadam, chupu taggadam, thalatirugudu/padipovadam leda spruha tappadam stroke (BE FAST) lakshanalu — ventane refer cheyandi (ESC-6.2).",
        "telugu_script": "హఠాత్తుగా ముఖం/చేయి/కాలు ఒకవైపు బలహీనత/తిమ్మిరి/పక్షవాతం, మాట తడబడటం, చూపు మసకబారడం, తలతిరగడం/పడిపోవడం లేదా స్పృహ తప్పడం స్ట్రోక్ (BE FAST) లక్షణాలు — వెంటనే రిఫర్ చేయండి (ESC-6.2).",
    },
    "ESC-6.3": {
        "hinglish": "Low sugar (70 mg/dl se kam): paseena, kampan, bhranti, tez dhadkan, chakkar. Agar vyakti jagrut ho aur nigal sake to turant cheeni/misri/toffee dein (ESC-1.3) aur usi din MO ko dikhayein; agar behosh ho, jhatke aayein ya sudhar na ho to 108 call kar turant refer karein (ESC-6.3).",
        "hindi_script": "लो शुगर (70 mg/dl से कम): पसीना, कंपन, भ्रम, तेज धड़कन, चक्कर। होश में हो तो तुरंत चीनी/मिश्री/टॉफी दें (ESC-1.3) और उसी दिन MO को दिखाएं; बेहोशी, झटके या सुधार न होने पर तुरंत 108 से रेफर करें (ESC-6.3)।",
        "tenglish": "Low blood sugar (70 mg/dl kanna takkuva): chematalu, vanuku, gundedad, thalatirugudu. Spruha lo unte ventane chakkera/candy ivvandi (ESC-1.3) mariyu ade roju MO ku chupinchandi; spruha lekapothe leda fits unte ventane 108 call cheyandi (ESC-6.3).",
        "telugu_script": "లో బ్లడ్ షుగర్ (70 mg/dl కంటే తక్కువ): చెమటలు, వణుకు, గందరగోళం, గుండె దడ, తలతిరగడం. స్పృహలో ఉంటే వెంటనే చక్కెర/మిస్రి/టాఫీ ఇచ్చి అదే రోజు MO కి చూపించండి; స్పృహ లేకపోతే లేదా మూర్ఛలు ఉంటే వెంటనే 108 కి కాల్ చేయండి (ESC-6.3).",
    },
    "ESC-6.4": {
        "hinglish": "BP 180/110 ya usse zyada bina kisi takleef ke bhi usi din Medical Officer ko refer karein (NCD-1.2). Agar saath mein tej sar dard, chhati mein dard, saans phoolna, bhranti ya ek taraf kamzori ho to 108 call kar turant refer karein (ESC-6.4).",
        "hindi_script": "BP 180/110 या अधिक होने पर बिना लक्षण के भी उसी दिन मेडिकल ऑफिसर को रेफर करें (NCD-1.2)। यदि तेज सिरदर्द, सीने में दर्द, सांस फूलना, भ्रम या एक ओर कमज़ोरी हो तो 108 से तुरंत रेफर करें (ESC-6.4)।",
        "tenglish": "BP 180/110 leda ekkuva unte ye samasya lekapoyina ade roju MO ku refer cheyandi (NCD-1.2). Tivra thala noppi, gunde noppi, aayasam leda okavaipu balahinatha unte 108 call chesi ventane refer cheyandi (ESC-6.4).",
        "telugu_script": "BP 180/110 లేదా ఎక్కువ ఉంటే లక్షణాలు లేకపోయినా అదే రోజు MO కి రిఫర్ చేయండి (NCD-1.2). తీవ్ర తలనొప్పి, ఛాతీ నొప్పి, ఆయాసం లేదా ఒకవైపు బలహీనత ఉంటే 108 కి కాల్ చేసి వెంటనే రిఫర్ చేయండి (ESC-6.4).",
    },

    # ------------------------------------------------------------------ HBNC (8)
    "HBNC-1.1": {
        "hinglish": "Ghar par delivery mein 7 HBNC visits (Din 1, 3, 7, 14, 21, 28, 42); hospital delivery mein 6 visits (Din 3, 7, 14, 21, 28, 42); caesarean ke baad visits Din 7 se shuru hote hain. Har visit par maa aur shishu dono ki jaanch karein (HBNC-1.1).",
        "hindi_script": "घर पर प्रसव होने पर 7 HBNC विज़िट (दिन 1, 3, 7, 14, 21, 28, 42); अस्पताल में प्रसव पर 6 विज़िट (दिन 3, 7, 14, 21, 28, 42); सिज़ेरियन के बाद विज़िट दिन 7 से शुरू होती हैं। हर विज़िट में मां और शिशु दोनों की जांच करें (HBNC-1.1)।",
        "tenglish": "Intlo delivery aithe 7 HBNC visits (Day 1, 3, 7, 14, 21, 28, 42); hospital delivery aithe 6 visits (Day 3, 7, 14, 21, 28, 42); caesarean aithe Day 7 nundi start avuthayi. Prati visit lo thalli, bidda iddarini check cheyandi (HBNC-1.1).",
        "telugu_script": "ఇంట్లో ప్రసవం అయితే 7 HBNC సందర్శనలు (రోజు 1, 3, 7, 14, 21, 28, 42); ఆసుపత్రిలో ప్రసవం అయితే 6 సందర్శనలు (రోజు 3, 7, 14, 21, 28, 42); సిజేరియన్ అయితే రోజు 7 నుండి ప్రారంభమవుతాయి. ప్రతి సందర్శనలో తల్లి, బిడ్డ ఇద్దరినీ పరీక్షించండి (HBNC-1.1).",
    },
    "HBNC-1.2": {
        "hinglish": "Low birth weight (LBW) = janam ke samay wajan 2.5 kg se kam: extra garmi (skin-to-skin), zyada baar stanpan aur 3 extra home visits (MCP card), saath hi 3, 6, 9, 12 mahine mein follow-up karein. Wajan 1.8 kg se kam ho to SNCU refer karein (ESC-4.4) (HBNC-1.2).",
        "hindi_script": "कम जन्म वजन (LBW) = जन्म पर वजन 2.5 kg से कम: अतिरिक्त गर्माहट (स्किन-टू-स्किन), बार-बार स्तनपान, 3 अतिरिक्त विज़िट और 3, 6, 9, 12 महीने में फॉलो-अप करें। वजन 1.8 kg से कम हो तो SNCU रेफर करें (ESC-4.4) (HBNC-1.2)।",
        "tenglish": "Low birth weight (LBW) = puttina baruvu 2.5 kg kanna takkuva: skin-to-skin vechadanam, ekkuvasarlu paalu, 3 extra visits mariyu 3, 6, 9, 12 nelalo follow-up cheyandi. Baruvu 1.8 kg kanna takkuva unte SNCU ku refer cheyandi (HBNC-1.2).",
        "telugu_script": "తక్కువ బరువు (LBW) = పుట్టినప్పుడు 2.5 kg కంటే తక్కువ: స్కిన్-టు-స్కిన్ వెచ్చదనం, తరచుగా తల్లిపాలు, 3 అదనపు సందర్శనలు మరియు 3, 6, 9, 12 నెలల్లో ఫాలో-అప్ చేయండి. బరువు 1.8 kg కంటే తక్కువ ఉంటే SNCU కి రిఫర్ చేయండి (HBNC-1.2).",
    },
    "HBNC-1.3": {
        "hinglish": "Har HBNC visit par shishu mein check karein: doodh chusna, rona, halchal, saans ki gati (1 poora minute) aur pasli chalna, taapman, naabhi, twacha par phode, aankh, piliya, potty/ulti aur wajan. Koi danger sign ho to turant refer karein (ESC-4) (HBNC-1.3).",
        "hindi_script": "हर HBNC विज़िट पर शिशु में जांचें: स्तनपान, रोना, सक्रियता, सांस की दर (1 पूरा मिनट) व पसली धंसना, तापमान, नाभि, त्वचा, आंखें, पीलिया, मल/उल्टी और वजन। खतरे का संकेत दिखे तो तुरंत रेफर करें (ESC-4) (HBNC-1.3)।",
        "tenglish": "Prati HBNC visit lo biddalo check cheyalsinavi: paalu taagadam, edupu, kadalikalu, swasa (1 nimisham) & chest indrawing, jwaram/chali, boddu, charmam, kallu, kaamerlu, malam/vanthulu, baruvu. Danger sign unte ventane refer (ESC-4) (HBNC-1.3).",
        "telugu_script": "ప్రతి HBNC సందర్శనలో బిడ్డలో పరీక్షించాల్సినవి: పాలు తాగడం, ఏడుపు, కదలికలు, శ్వాస (1 నిమిషం) & ఛాతీ గుంజడం, ఉష్ణోగ్రత, బొడ్డు, చర్మం, కళ్లు, కామెర్లు, మలం/వాంతులు, బరువు. ప్రమాద సంకేతం ఉంటే వెంటనే రిఫర్ చేయండి (HBNC-1.3).",
    },
    "HBNC-2.1": {
        "hinglish": "Janam ke 1 ghante ke andar stanpan shuru karein. Pehle 6 mahine sirf maa ka doodh dein — paani, shahad, ghutti ya upar ka doodh bilkul na dein. Pehla peela doodh (colostrum) zaroor pilayein (HBNC-2.1).",
        "hindi_script": "जन्म के 1 घंटे के भीतर स्तनपान शुरू करें। पहले 6 महीने केवल मां का दूध दें — पानी, शहद, घुट्टी या बाहरी दूध बिल्कुल न दें। पहला गाढ़ा पीला दूध (कोलोस्ट्रम) ज़रूर पिलाएं (HBNC-2.1)।",
        "tenglish": "Puttina 1 ganta lopu thallipaalu start cheyandi. Modati 6 nelalu thallipaalu matrame ivvali — neellu, tene, ghutti leda bayati paalu asalu ivvakudadu. Modati pasupu paalu (colostrum) tappakunda ivvali (HBNC-2.1).",
        "telugu_script": "పుట్టిన 1 గంటలోపే తల్లిపాలు పట్టడం ప్రారంభించండి. మొదటి 6 నెలలు కేవలం తల్లిపాలు మాత్రమే ఇవ్వాలి — నీళ్లు, తేనె, గుట్టి లేదా ఇతర పాలు అస్సలు ఇవ్వకూడదు. ముర్రుపాలు (colostrum) తప్పనిసరిగా పట్టండి (HBNC-2.1).",
    },
    "HBNC-2.2": {
        "hinglish": "Shishu ko maa ke skin-to-skin garm rakhein, sir/haath-pair dhakein. Taapman 97 °F se kam ho to garm karke 1 ghante baad phir dekhein (95.9 °F se kam par refer karein, ESC-4.3). Pehle 48 ghante na nehlayein; LBW shishu ko 2000 g wajan tak na nehlayein (HBNC-2.2).",
        "hindi_script": "शिशु को मां से त्वचा-से-त्वचा चिपकाकर गर्म रखें, सिर व हाथ-पैर ढकें। तापमान 97 °F से कम हो तो गर्म करके 1 घंटे बाद फिर जांचें (95.9 °F से कम होने पर रेफर करें, ESC-4.3)। पहले 48 घंटे न नहलाएं; कम वजन वाले शिशु को 2000 g होने तक न नहलाएं (HBNC-2.2)।",
        "tenglish": "Biddanu skin-to-skin tho vechaga unchi thala/chethulu/kaallu kappandi. Temperature 97 °F kanna takkuva unte vechaga chesi 1 ganta taruvata check cheyandi (95.9 °F kanna takkuva unte refer). Modati 48 gantalu snanam cheyinchakudadu; LBW biddanu 2000 g vache varaku snanam cheyinchakudadu (HBNC-2.2).",
        "telugu_script": "శిశువును స్కిన్-టు-స్కిన్ ద్వారా వెచ్చగా ఉంచి తల, చేతులు, కాళ్లు కప్పండి. ఉష్ణోగ్రత 97 °F కంటే తక్కువ ఉంటే వెచ్చగా చేసి 1 గంట తర్వాత మళ్లీ చూడండి (95.9 °F కంటే తక్కువ ఉంటే రిఫర్ చేయండి). మొదటి 48 గంటలు స్నానం చేయించకూడదు; LBW బిడ్డకు 2000 g బరువు వచ్చే వరకు స్నానం చేయించవద్దు (HBNC-2.2).",
    },
    "HBNC-2.3": {
        "hinglish": "Shishu ki naabhi par kuch bhi na lagayein (tel, raakh, gobar, powder ya malham nahi). Naabhi ko saaf aur sookha rakhein (HBNC-2.3).",
        "hindi_script": "शिशु की नाभि पर कुछ भी न लगाएं (तेल, राख, गोबर, पाउडर या मलहम नहीं)। नाभि को साफ और सूखा रखें (HBNC-2.3)।",
        "tenglish": "Bidda boddu paina emi rayakudadu (noone, boodidha, peda, powder leda ointment vaddu). Boddunu subhranga mariyu podiga unchandi (HBNC-2.3).",
        "telugu_script": "శిశువు బొడ్డుపై ఏమీ రాయకూడదు (నూనె, బూడిద, పేడ, పౌడర్ లేదా మలాం వద్దు). బొడ్డును శుభ్రంగా మరియు పొడిగా ఉంచండి (HBNC-2.3).",
    },
    "HBNC-3.1": {
        "hinglish": "Har visit mein maa se bleeding (kitne pad badle), bukhar, badbudar sraav, dard, stan ki takleef aur jhatke ke baare mein poochein (danger sign par turant refer, ESC-3). Delivery ke baad 180 din tak 1 Red IFA aur 6 mahine tak 2 calcium goli rozana jari rakhein (HBNC-3.1).",
        "hindi_script": "हर विज़िट में मां से रक्तस्राव (कितने पैड बदले), बुखार, बदबूदार स्राव, दर्द, स्तन समस्या और झटके के बारे में पूछें। प्रसव के बाद 180 दिन तक रोज़ 1 लाल IFA व 6 महीने तक 2 कैल्शियम गोली जारी रखें (HBNC-3.1)।",
        "tenglish": "Prati visit lo thallini bleeding (enno pads), jwaram, durvasana discharge, noppi, rommu samasyalu, fits gurinchi adagandi. Delivery taruvata 180 rojulu roju 1 Red IFA mariyu 6 nelalu 2 calcium tablets konasaginchandi (HBNC-3.1).",
        "telugu_script": "ప్రతి సందర్శనలో తల్లిని రక్తస్రావం (ఎన్ని ప్యాడ్లు), జ్వరం, దుర్వాసన స్రావం, నొప్పి, రొమ్ము సమస్యలు, మూర్ఛల గురించి అడగండి. ప్రసవం తర్వాత 180 రోజులు రోజుకు 1 ఎరుపు IFA, 6 నెలలు 2 క్యాల్షియం మాత్రలు కొనసాగించండి (HBNC-3.1).",
    },
    "HBNC-4.1": {
        "hinglish": "HBNC poora hone ke baad ASHA bachche ke 3rd, 6th, 9th, 12th aur 15th mahine mein 5 HBYC home visits karti hai — growth, teekakaran, 6 mahine tak keval stanpan, 6 mahine par upri aahar, ORS/zinc aur khel-baatchit dekhne ke liye (HBNC-4.1).",
        "hindi_script": "HBNC पूरा होने के बाद ASHA बच्चे के 3, 6, 9, 12 और 15वें महीने में 5 HBYC होम विज़िट करती हैं — वृद्धि, टीकाकरण, 6 महीने तक केवल स्तनपान, 6 महीने पर ऊपरी आहार और ORS/ज़िंक जांचने के लिए (HBNC-4.1)।",
        "tenglish": "HBNC taruvata ASHA bidda 3rd, 6th, 9th, 12th, 15th nelalalo 5 HBYC home visits chestaru — edugudala, teekalu, 6 nelalu thallipaalu, 6 nelalaku anubandha aaharam, ORS/zinc check cheyadaniki (HBNC-4.1).",
        "telugu_script": "HBNC పూర్తయ్యాక ASHA బిడ్డ 3, 6, 9, 12, 15వ నెలల్లో 5 HBYC గృహ సందర్శనలు చేస్తారు — ఎదుగుదల, టీకాలు, 6 నెలల వరకు కేవలం తల్లిపాలు, 6 నెలలకు అనుబంధ ఆహారం, ORS/జింక్ పరిశీలించడానికి (HBNC-4.1).",
    },

    # ------------------------------------------------------------------ NUT (7)
    "NUT-1.1": {
        "hinglish": "6 se 59 mahine ke sabhi bachchon ko MUAC tape se naapein aur dono pairon mein sujan (bilateral pitting oedema) dekhein. 6 mahine se chhote shishu mein MUAC nahi naapte (NUT-2.4). Chandrapuri mein har mahine MUAC check hota hai (NUT-1.1).",
        "hindi_script": "6 से 59 महीने के सभी बच्चों को MUAC टेप से नापें और दोनों पैरों में सूजन (गड्ढा पड़ने वाली सूजन) देखें। 6 महीने से छोटे शिशु में MUAC नहीं नापते (NUT-2.4)। चंद्रापुरी में हर महीने MUAC जांच होती है (NUT-1.1)।",
        "tenglish": "6 nundi 59 nelala pillalandarini MUAC tape tho kolichi rendu paadallo vaapu (oedema) undo ledo chudandi. 6 nelala lopu pillalaku MUAC kolavaru (NUT-2.4). Chandrapuri lo prati nela MUAC check chestaru (NUT-1.1).",
        "telugu_script": "6 నుండి 59 నెలల పిల్లలందరికీ MUAC టేప్‌తో కొలిచి రెండు పాదాల్లో వాపు (oedema) ఉందో లేదో చూడండి. 6 నెలల లోపు శిశువులకు MUAC కొలవరు (NUT-2.4). చంద్రాపురిలో ప్రతి నెల MUAC పరీక్షిస్తారు (NUT-1.1).",
    },
    "NUT-1.2": {
        "hinglish": "MUAC (6–59 mahine): 11.5 cm se kam ya dono pairon mein sujan = Red / SAM (Severe Acute Malnutrition); 11.5–12.4 cm = Yellow / MAM; 12.5 cm ya zyada = Green / normal (NUT-1.2).",
        "hindi_script": "MUAC (6–59 महीने): 11.5 cm से कम या दोनों पैरों में सूजन = लाल / SAM (गंभीर कुपोषण); 11.5–12.4 cm = पीला / MAM; 12.5 cm या अधिक = हरा / सामान्य (NUT-1.2)।",
        "tenglish": "MUAC (6–59 nelalu): 11.5 cm kanna takkuva leda rendu paadallo vaapu = Red / SAM (tivra poshakahaara lopam); 11.5–12.4 cm = Yellow / MAM; 12.5 cm leda ekkuva = Green / normal (NUT-1.2).",
        "telugu_script": "MUAC (6–59 నెలలు): 11.5 cm కంటే తక్కువ లేదా రెండు పాదాల్లో వాపు = ఎరుపు / SAM (తీవ్ర పోషకాహార లోపం); 11.5–12.4 cm = పసుపు / MAM; 12.5 cm లేదా ఎక్కువ = ఆకుపచ్చ / సాధారణం (NUT-1.2).",
    },
    "NUT-2.1": {
        "hinglish": "SAM bachche mein koi bhi complication ho (bhookh na lagna, gambhir dublapan, dono pairon mein sujan, peelapan, susti/behoshi, chidchidapan, saans ki dikkat ya severe dehydration) to turant NRC refer karein (NUT-2.1, ESC-5.5).",
        "hindi_script": "SAM बच्चे में कोई भी जटिलता हो (भूख न लगना, गंभीर दुबलापन, दोनों पैरों में सूजन, पीलापन, सुस्ती/बेहोशी, सांस की तकलीफ या निर्जलीकरण) तो तुरंत NRC रेफर करें (NUT-2.1, ESC-5.5)।",
        "tenglish": "SAM biddalo ye complication unna (aakali lekapovadam, rendu paadala vaapu, palladanam, neerasam, aayasam, dehydration) ventane NRC ku refer cheyandi (NUT-2.1, ESC-5.5).",
        "telugu_script": "SAM బిడ్డలో ఏదైనా సమస్య ఉంటే (ఆకలి లేకపోవడం, రెండు పాదాల వాపు, పాలిపోవడం, నీరసం, శ్వాస ఇబ్బంది లేదా డీహైడ్రేషన్) వెంటనే NRC కి రిఫర్ చేయండి (NUT-2.1, ESC-5.5).",
    },
    "NUT-2.2": {
        "hinglish": "Bina complication wale SAM bachche (MUAC < 11.5 cm, jagrut, bina sujan) ko ANM/CHO/MO ke paas medical check aur appetite test ke liye le jayein. Appetite test fail ho to NRC bhejein; pass ho to CMAM ke tahat ilaj aur regular follow-up karein (NUT-2.2).",
        "hindi_script": "बिना जटिलता वाले SAM बच्चे (MUAC < 11.5 cm, सतर्क, बिना सूजन) को ANM/CHO/MO के पास मेडिकल जांच व भूख परीक्षण (appetite test) के लिए ले जाएं। फेल होने पर NRC भेजें; पास होने पर CMAM के तहत देखभाल करें (NUT-2.2)।",
        "tenglish": "Complication leni SAM biddanu (MUAC < 11.5 cm, active, vaapu lekunda) ANM/CHO/MO daggara medical check & appetite test ku teesukellandi. Fail aithe NRC, pass aithe CMAM follow-up cheyandi (NUT-2.2).",
        "telugu_script": "సమస్యలు లేని SAM బిడ్డను (MUAC < 11.5 cm, చురుకుగా, వాపు లేకుండా) ANM/CHO/MO వద్దకు వైద్య పరీక్ష మరియు ఆకలి పరీక్షకు తీసుకెళ్లండి. ఫెయిల్ అయితే NRC కి, పాస్ అయితే CMAM ఫాలో-అప్ చేయండి (NUT-2.2).",
    },
    "NUT-2.3": {
        "hinglish": "MAM bachche (MUAC 11.5–12.4 cm) ke liye: parivar ko baar-baar urja-bharpur khana aur stanpan jari rakhne ki salah dein, Anganwadi se poshan dilwayein, beemari/teeka check karein aur har mahine MUAC dobara naapein (NUT-2.3).",
        "hindi_script": "MAM बच्चे (MUAC 11.5–12.4 cm) के लिए: परिवार को बार-बार पौष्टिक भोजन व स्तनपान जारी रखने की सलाह दें, आंगनवाड़ी से पूरक पोषण दिलाएं, बीमारी/टीकाकरण जांचें और हर महीने MUAC फिर नापें (NUT-2.3)।",
        "tenglish": "MAM bidda (MUAC 11.5–12.4 cm) kosam: tarachuga balamaina aaharam & thallipaalu ivvamani cheppandi, Anganwadi poshana andinchandi, jabbu/teekalu check chesi prati nela MUAC kolavandi (NUT-2.3).",
        "telugu_script": "MAM బిడ్డ (MUAC 11.5–12.4 cm) కోసం: తరచుగా శక్తివంతమైన ఆహారం & తల్లిపాలు ఇవ్వమని చెప్పండి, అంగన్‌వాడీ పోషకాహారం ఇప్పించి, ప్రతి నెల MUAC కొలవండి (NUT-2.3).",
    },
    "NUT-2.4": {
        "hinglish": "6 mahine se chhote shishu par MUAC use na karein. Agar shishu bahut dubla ho, sujan (oedema) ho ya doodh chusne mein bahut kamzor ho to turant refer karein (ESC-5.5), aur keval stanpan ka sahyog karein (NUT-2.4).",
        "hindi_script": "6 महीने से छोटे शिशु पर MUAC उपयोग न करें। यदि शिशु अत्यधिक दुबला हो, सूजन हो या स्तनपान करने में बहुत कमज़ोर हो तो तुरंत रेफर करें (ESC-5.5), और केवल स्तनपान का समर्थन करें (NUT-2.4)।",
        "tenglish": "6 nelala lopu biddaku MUAC vaadakudadu. Bidda chala sannaga unna, vaapu unna leda paalu cheekataniki chala balahinanga unna ventane refer cheyandi (ESC-5.5) (NUT-2.4).",
        "telugu_script": "6 నెలల లోపు శిశువుకు MUAC వాడకూడదు. బిడ్డ చాలా సన్నగా ఉన్నా, వాపు ఉన్నా లేదా పాలు తాగడానికి చాలా బలహీనంగా ఉన్నా వెంటనే రిఫర్ చేయండి (ESC-5.5) (NUT-2.4).",
    },
    "NUT-2.5": {
        "hinglish": "Kuposhan rokne ke liye: pehle 6 mahine keval maa ka doodh, 6 mahine par stanpan ke saath upri aahar shuru karein, aur beemari ke dauran va baad mein extra khana dein (NUT-2.5).",
        "hindi_script": "कुपोषण रोकने के लिए: पहले 6 महीने केवल मां का दूध, 6 महीने पर स्तनपान के साथ ऊपरी आहार शुरू करें, और बीमारी के दौरान व बाद में अतिरिक्त भोजन दें (NUT-2.5)।",
        "tenglish": "Poshakahaara lopam raakunda: modati 6 nelalu kevalam thallipaalu, 6 nelalaku thallipaalatho paatu anubandha aaharam start chesi, jabbu samayam lo mariyu taruvata extra aaharam ivvandi (NUT-2.5).",
        "telugu_script": "పోషకాహార లోపం నివారణకు: మొదటి 6 నెలలు కేవలం తల్లిపాలు, 6 నెలల తర్వాత తల్లిపాలతో పాటు అనుబంధ ఆహారం ప్రారంభించి, అనారోగ్య సమయంలో మరియు తర్వాత అదనపు ఆహారం ఇవ్వండి (NUT-2.5).",
    },

    # ------------------------------------------------------------------ NCD (7)
    "NCD-1.1": {
        "hinglish": "30 saal aur usse zyada umar ke sabhi purushon aur mahilaon ki BP aur diabetes screening saal mein ek baar hoti hai. ASHA CBAC form bharti hai; CBAC score 4 se zyada hone par screening ki prathmikta di jaati hai (NCD-1.1).",
        "hindi_script": "30 वर्ष और उससे अधिक आयु के सभी पुरुषों व महिलाओं की BP और शुगर जांच वर्ष में एक बार होती है। ASHA CBAC फॉर्म भरती हैं; स्कोर 4 से अधिक होने पर जांच को प्राथमिकता दें (NCD-1.1)।",
        "tenglish": "30 years mariyu pai vayasu varandariki samvatsaraniki okasari BP & sugar screening chestaru. ASHA CBAC form nimpali; CBAC score 4 kanna ekkuva unte mundu ga screening cheyali (NCD-1.1).",
        "telugu_script": "30 ఏళ్లు మరియు ఆ పైబడిన వారందరికీ ఏడాదికి ఒకసారి BP, షుగర్ పరీక్షలు చేస్తారు. ASHA CBAC ఫారం నింపాలి; CBAC స్కోరు 4 కంటే ఎక్కువ ఉంటే ప్రాధాన్యతతో పరీక్షించాలి (NCD-1.1).",
    },
    "NCD-1.2": {
        "hinglish": "Hypertension = do alag maukon par BP 140/90 mmHg ya zyada. Screening BP 140/90+ ho to confirm aur ilaj ke liye Medical Officer (PHC) ke paas bhejein. Agar BP 180/110 ya zyada ho to usi din refer karein (ESC-6.4) (NCD-1.2).",
        "hindi_script": "उच्च रक्तचाप = दो अलग अवसरों पर BP 140/90 mmHg या अधिक। स्क्रीनिंग में BP 140/90+ हो तो पुष्टि व इलाज के लिए मेडिकल ऑफिसर के पास भेजें। BP 180/110 या अधिक होने पर उसी दिन रेफर करें (ESC-6.4) (NCD-1.2)।",
        "tenglish": "Hypertension = rendu veru veru sarlu BP 140/90 mmHg leda ekkuva undadam. Screening BP 140/90+ unte MO daggara pampali. BP 180/110 leda ekkuva unte ade roju refer cheyandi (ESC-6.4) (NCD-1.2).",
        "telugu_script": "అధిక రక్తపోటు = రెండు వేర్వేరు సార్లు BP 140/90 mmHg లేదా ఎక్కువ ఉండటం. స్క్రీనింగ్ BP 140/90+ ఉంటే MO వద్దకు పంపాలి. BP 180/110 లేదా ఎక్కువ ఉంటే అదే రోజు రిఫర్ చేయండి (ESC-6.4) (NCD-1.2).",
    },
    "NCD-1.3": {
        "hinglish": "Glucostrip se random blood sugar 140 mg/dl ya usse zyada aaye to sandehit diabetes hai — confirmation ke liye Medical Officer ke paas bhejein (diagnosis: fasting >= 126, 2h post-meal >= 200, HbA1c >= 6.5%, ya lakshan ke saath random >= 200) (NCD-1.3).",
        "hindi_script": "ग्लूकोस्ट्रिप से रैंडम ब्लड शुगर 140 mg/dl या अधिक आए तो संदिग्ध मधुमेह है — पुष्टि के लिए मेडिकल ऑफिसर के पास भेजें (जांच मानक: फास्टिंग >= 126, भोजन के 2 घंटे बाद >= 200, HbA1c >= 6.5%) (NCD-1.3)।",
        "tenglish": "Random blood sugar 140 mg/dl leda ekkuva vasthe diabetes anumana case — confirmation kosam Medical Officer ku pampandi (fasting >= 126, post-meal >= 200, HbA1c >= 6.5%) (NCD-1.3).",
        "telugu_script": "రాండమ్ బ్లడ్ షుగర్ 140 mg/dl లేదా అంతకంటే ఎక్కువ వస్తే మధుమేహ అనుమానిత కేసు — నిర్ధారణ కోసం మెడికల్ ఆఫీసర్ వద్దకు పంపండి (ఫాస్టింగ్ >= 126, భోజనం తర్వాత 2 గం. >= 200, HbA1c >= 6.5%) (NCD-1.3).",
    },
    "NCD-2.1": {
        "hinglish": "ASHA har BP/sugar mareez ke ghar har mahine jaati hai: dawai, khan-paan, aur har mahine BP/sugar check va dawai refill (PHC) karwayein. BP 140/90+ ya sugar high rahe to MO review karwayein (BP 180/110+ par usi din refer, ESC-6.4); saal mein kam se kam 1 baar doctor review zaroori hai (NCD-2.1).",
        "hindi_script": "ASHA हर BP/शुगर मरीज के घर हर महीने जाएं: दवा, खान-पान, और हर महीने BP/शुगर जांच व दवा रीफिल कराएं। BP 140/90+ या शुगर अधिक रहे तो MO से दिखाएं (BP 180/110+ पर उसी दिन रेफर); वर्ष में कम से कम 1 बार डॉक्टर जांच ज़रूरी है (NCD-2.1)।",
        "tenglish": "ASHA prati nela BP/sugar rogi intiki velli mandulu, diet, nela nela BP/sugar check & refill chudali. BP 140/90+ leda sugar high unte MO ku chupinchali (BP 180/110+ unte ade roju refer); year lo 1 sari doctor review tappanisari (NCD-2.1).",
        "telugu_script": "ASHA ప్రతి నెల BP/షుగర్ రోగి ఇంటికి వెళ్లి మందులు, ఆహారం, నెలనెలా పరీక్ష & మందుల రీఫిల్ చూడాలి. BP 140/90+ లేదా షుగర్ ఎక్కువగా ఉంటే MO కి చూపించాలి (BP 180/110+ అయితే అదే రోజు రిఫర్); ఏడాదికి ఒకసారి డాక్టర్ పరీక్ష తప్పనిసరి (NCD-2.1).",
    },
    "NCD-2.2": {
        "hinglish": "Mareez theek mehsoos karein ya reading normal aaye tab bhi khud se BP/sugar ki dawai band na karein. ASHA BP/diabetes ki dawai ya insulin shuru, band ya dose change nahi karti — yeh sirf Medical Officer tay karte hain (NCD-2.2, SCP-1.2).",
        "hindi_script": "मरीज ठीक महसूस करें या रीडिंग सामान्य आए तब भी अपने मन से BP/शुगर की दवा बंद न करें। ASHA BP/शुगर की दवा या इंसुलिन शुरू, बंद या डोज़ बदलाव नहीं करतीं — यह केवल मेडिकल ऑफिसर तय करते हैं (NCD-2.2, SCP-1.2)।",
        "tenglish": "Rogi baga unna leda reading normal unna sonthanga BP/sugar mandulu aapakudadu. ASHA BP/sugar mandulu leda insulin start, stop leda dose marchakudadu — idi MO matrame nirnayistaru (NCD-2.2, SCP-1.2).",
        "telugu_script": "రోగికి ఆరోగ్యంగా అనిపించినా లేదా రీడింగ్ సాధారణంగా ఉన్నా సొంతంగా BP/షుగర్ మందులు ఆపకూడదు. ASHA మందులు లేదా ఇన్సులిన్ ప్రారంభించకూడదు/ఆపకూడదు/డోస్ మార్చకూడదు — ఇది MO మాత్రమే నిర్ణయిస్తారు (NCD-2.2, SCP-1.2).",
    },
    "NCD-2.3": {
        "hinglish": "Low sugar = 70 mg/dl se kam (kampan, paseena, bhranti, chakkar, dhundhla dikhna). Agar jagrut ho to turant cheeni/misri/toffee dein aur diabetes mareez ko hamesha meetha paas rakhne ki salah dein; behoshi/jhatke par turant refer karein (ESC-6.3) (NCD-2.3).",
        "hindi_script": "लो शुगर = 70 mg/dl से कम (कंपन, पसीना, भ्रम, चक्कर, धुंधला दिखना)। होश में हो तो तुरंत चीनी/मिश्री/टॉफी दें और मरीज को हमेशा मीठा साथ रखने की सलाह दें; बेहोशी/झटके पर तुरंत रेफर करें (ESC-6.3) (NCD-2.3)।",
        "tenglish": "Low sugar = 70 mg/dl kanna takkuva (vanuku, chematalu, thalatirugudu). Spruha lo unte ventane chakkera/candy ivvandi mariyu eppudu chakkera daggaralo unchukomani cheppandi; spruha lekapothe ventane refer (ESC-6.3) (NCD-2.3).",
        "telugu_script": "లో షుగర్ = 70 mg/dl కంటే తక్కువ (వణుకు, చెమటలు, తలతిరగడం). స్పృహలో ఉంటే వెంటనే చక్కెర/మిస్రి/టాఫీ ఇచ్చి, ఎప్పుడూ తీపి దగ్గర ఉంచుకోమని చెప్పండి; స్పృహ లేకపోతే వెంటనే రిఫర్ చేయండి (ESC-6.3) (NCD-2.3).",
    },
    "NCD-3.1": {
        "hinglish": "Lifestyle salah: poore din mein adhiktam 1 chammach (5 g) namak (achaar/papad/namkeen se bachein), hafte mein kam se kam 5 din roz 30 minute (150 min/hafta) vyayam, tambaku/sharab bilkul band, aur zyada phal-sabzi va saabut anaaj khayein (NCD-3.1).",
        "hindi_script": "जीवनशैली सलाह: पूरे दिन में अधिकतम 1 चम्मच (5 g) नमक (अचार/पापड़ से बचें), सप्ताह में कम से कम 5 दिन रोज़ 30 मिनट (150 मिनट/सप्ताह) व्यायाम, तंबाकू/शराब पूरी तरह बंद, और अधिक फल-सब्ज़ी व साबुत अनाज खाएं (NCD-3.1)।",
        "tenglish": "Jeevana shaili salaha: rojuki garishtanga 1 spoon (5 g) uppu matrame (ooragaya/appadalu vaddu), varam lo 5 rojulu roju 30 nimishalu (150 min/week) vyayamam, pogaku/madhyam maneyali, pandlu-kooragayalu ekkuva tinali (NCD-3.1).",
        "telugu_script": "జీవనశైలి సలహా: రోజుకు గరిష్టంగా 1 చెంచా (5 g) ఉప్పు మాత్రమే (ఊరగాయ/అప్పడాలు వద్దు), వారానికి 5 రోజులు రోజుకు 30 నిమిషాలు వ్యాయామం, పొగాకు/మద్యం మానేయాలి, పండ్లు, కూరగాయలు ఎక్కువగా తినాలి (NCD-3.1).",
    },

    # ------------------------------------------------------------------ CHD (10)
    "CHD-1.1": {
        "hinglish": "ORS banana: 1 packet ORS ko 1 litre saaf (ubaal kar thande kiye) peene ke paani mein saaf bartan mein gholein. Bacha hua ORS ghol 24 ghante baad phek dein aur naya banayein (CHD-1.1).",
        "hindi_script": "ORS बनाना: 1 पैकेट ORS को 1 लीटर साफ (उबालकर ठंडे किए) पीने के पानी में साफ बर्तन में घोलें। बचा हुआ ORS घोल 24 घंटे बाद फेंक दें और ताज़ा बनाएं (CHD-1.1)।",
        "tenglish": "ORS tayari: 1 packet ORS nu 1 litre subhramaina (kachi challarchina) neellalo subhramaina ginnelo kalapandi. 24 gantala taruvata migilina ORS paaresi kothadi kalapali (CHD-1.1).",
        "telugu_script": "ORS తయారీ: 1 ప్యాకెట్ ORS ను 1 లీటర్ శుభ్రమైన (కాచి చల్లార్చిన) నీటిలో శుభ్రమైన పాత్రలో కలపండి. 24 గంటల తర్వాత మిగిలిన ORS పారవేసి కొత్తది కలపాలి (CHD-1.1).",
    },
    "CHD-1.2": {
        "hinglish": "Har patle dast ke baad ORS ki matra: 2 saal tak ke bachche ko 50 se 100 ml; 2 saal ya bade ko 100 se 200 ml chammach/katori se thoda-thoda pilayein. Ulti ho to 10 minute ruk kar dheere pilayein; maa ko ghar ke liye 2 ORS packet dein (CHD-1.2).",
        "hindi_script": "हर पतले दस्त के बाद ORS की मात्रा: 2 वर्ष तक के बच्चे को 50 से 100 ml; 2 वर्ष या बड़े को 100 से 200 ml चम्मच/कप से थोड़ा-थोड़ा पिलाएं। उल्टी हो तो 10 मिनट रुककर धीरे पिलाएं; घर के लिए 2 ORS पैकेट दें (CHD-1.2)।",
        "tenglish": "Prati loose motion taruvata ORS: 2 years lopu biddaku 50–100 ml; 2 years leda pedda variki 100–200 ml spoon/cup tho mellaga ivvandi. Vanthi aithe 10 nimishalu aagi malli mellaga ivvandi; intiki 2 ORS packets ivvandi (CHD-1.2).",
        "telugu_script": "ప్రతి విరేచనం తర్వాత ORS: 2 ఏళ్ల లోపు బిడ్డకు 50–100 ml; 2 ఏళ్లు లేదా పెద్దవారికి 100–200 ml చెంచా/కప్పుతో కొద్దికొద్దిగా ఇవ్వండి. వాంతి అయితే 10 నిమిషాలు ఆగి మెల్లగా పట్టండి; ఇంటికి 2 ORS ప్యాకెట్లు ఇవ్వండి (CHD-1.2).",
    },
    "CHD-1.3": {
        "hinglish": "Zinc (20 mg goli): 2–6 mahine ke bachche ko aadhi goli (10 mg) din mein 1 baar; 6 mahine–5 saal ke bachche ko 1 poori goli (20 mg) din mein 1 baar, lagatar 14 din dein (dast rukne par bhi poora karein). 2 mahine se chhote shishu ko zinc na dein — ANM/MO se dikhwayein (CHD-1.3).",
        "hindi_script": "ज़िंक (20 mg गोली): 2–6 महीने के बच्चे को आधी गोली (10 mg) दिन में 1 बार; 6 महीने–5 वर्ष के बच्चे को 1 पूरी गोली (20 mg) दिन में 1 बार, लगातार 14 दिन दें (दस्त रुकने पर भी पूरा करें)। 2 महीने से छोटे शिशु को ज़िंक न दें (CHD-1.3)।",
        "tenglish": "Zinc (20 mg tablet): 2–6 nelala pillalaku ara tablet (10 mg) rojuko sari; 6 nelalu–5 years pillalaku 1 full tablet (20 mg) rojuko sari, 14 rojulu (virechanalu aagina) ivvali. 2 nelala lopu biddaku zinc ivvakudadu — ANM/MO ku chupinchandi (CHD-1.3).",
        "telugu_script": "జింక్ (20 mg మాత్ర): 2–6 నెలల బిడ్డకు సగం మాత్ర (10 mg) రోజుకు 1 సారి; 6 నెలలు–5 ఏళ్ల పిల్లలకు 1 పూర్తి మాత్ర (20 mg) రోజుకు 1 సారి, 14 రోజులు (విరేచనాలు ఆగినా) ఇవ్వాలి. 2 నెలల లోపు బిడ్డకు జింక్ ఇవ్వకూడదు (CHD-1.3).",
    },
    "CHD-1.4": {
        "hinglish": "Dast ke dauran khana aur maa ka doodh band na karein — stanpan aur bhojan jari rakhein aur beemari ke dauran va baad mein extra feeds dein (CHD-1.4).",
        "hindi_script": "दस्त के दौरान खाना और स्तनपान बंद न करें — भोजन व मां का दूध जारी रखें और बीमारी के दौरान व बाद में अतिरिक्त खुराक दें (CHD-1.4)।",
        "tenglish": "Virechanalu unnappudu aaharam mariyu thallipaalu aapakudadu — pattu paalu mariyu aaharam konasaginchi taruvata kuda extra aaharam ivvandi (CHD-1.4).",
        "telugu_script": "విరేచనాల సమయంలో ఆహారం మరియు తల్లిపాలు ఆపకూడదు — తల్లిపాలు, ఆహారం కొనసాగిస్తూ అనారోగ్యం సమయంలో మరియు తర్వాత అదనపు ఆహారం ఇవ్వండి (CHD-1.4).",
    },
    "CHD-1.5": {
        "hinglish": "Dehydration check: Severe (sust/behosh, dhansi aankhein, na pi paana, skin pinch > 2 sec) -> turant refer (ESC-5.3). Some dehydration -> ANM/facility par ORS (Plan B). No dehydration -> ghar par ORS + zinc + khana (CHD-1.5).",
        "hindi_script": "निर्जलीकरण जांच: गंभीर (सुस्त/बेहोश, धंसी आंखें, पी न पाना, त्वचा > 2 सेकंड) -> तुरंत रेफर (ESC-5.3)। हल्का निर्जलीकरण -> ANM/केंद्र में ORS (Plan B)। निर्जलीकरण नहीं -> घर पर ORS + ज़िंक + आहार (CHD-1.5)।",
        "tenglish": "Dehydration check: Severe (neerasam/spruha lekapovadam, lothu kallu, taagalekapovadam, skin pinch > 2 sec) -> ventane refer (ESC-5.3). Some dehydration -> ANM daggara ORS. No dehydration -> intlo ORS + zinc + aaharam (CHD-1.5).",
        "telugu_script": "డీహైడ్రేషన్ పరీక్ష: తీవ్రం (స్పృహ లేకపోవడం, లోతు కళ్లు, తాగలేకపోవడం, చర్మం > 2 సెకన్లు) -> వెంటనే రిఫర్ (ESC-5.3). కొంత డీహైడ్రేషన్ -> ANM వద్ద ORS. లేకపోతే -> ఇంట్లో ORS + జింక్ + ఆహారం (CHD-1.5).",
    },
    "CHD-1.6": {
        "hinglish": "Agar bachcha zyada beemar ho, doodh/paani na pi paaye, potty mein khoon aaye, bukhar aaye ya dast 14 din ya zyada chale to turant hospital/ANM ke paas le jayein (CHD-1.6, ESC-5.3).",
        "hindi_script": "यदि बच्चा अधिक बीमार दिखे, पी/स्तनपान न कर पाए, मल में खून आए, बुखार आए या दस्त 14 दिन या अधिक चलें तो तुरंत स्वास्थ्य केंद्र ले जाएं (CHD-1.6, ESC-5.3)।",
        "tenglish": "Bidda ekkuva jabbu padina, paalu/neellu taagalekapoyina, malam lo raktam padda, jwaram vachina leda 14+ rojulu virechanalu unte ventane hospital ku teesukellandi (CHD-1.6, ESC-5.3).",
        "telugu_script": "బిడ్డ ఆరోగ్యం క్షీణించినా, పాలు/నీళ్లు తాగలేకపోయినా, మలంలో రక్తం పడినా, జ్వరం వచ్చినా లేదా 14+ రోజులు విరేచనాలు ఉంటే వెంటనే ఆసుపత్రికి తీసుకెళ్లండి (CHD-1.6, ESC-5.3).",
    },
    "CHD-2.1": {
        "hinglish": "Bachche mein bukhar = shareer garam lagna ya temperature 37.5 °C (99.5 °F) ya usse zyada hona. Hamesha pehle danger signs dekhein (ESC-5.1, ESC-5.4); 2 mahine se chhote shishu mein 99 °F+ bhi danger hai (ESC-4.3) (CHD-2.1).",
        "hindi_script": "बच्चे में बुखार = शरीर गर्म लगना या तापमान 37.5 °C (99.5 °F) या अधिक होना। हमेशा पहले खतरे के संकेत जांचें (ESC-5.1, ESC-5.4); 2 महीने से छोटे शिशु में ESC-4.3 देखें (CHD-2.1)।",
        "tenglish": "Pillalo jwaram = shareeram vediga undadam leda temperature 37.5 °C (99.5 °F) leda ekkuva. Modata danger signs chudandi (ESC-5.1, ESC-5.4); 2 nelala lopu biddalo ESC-4.3 chudandi (CHD-2.1).",
        "telugu_script": "పిల్లల్లో జ్వరం = శరీరం వేడిగా ఉండటం లేదా ఉష్ణోగ్రత 37.5 °C (99.5 °F) లేదా ఎక్కువ. ముందుగా ప్రమాద సంకేతాలు చూడండి (ESC-5.1, ESC-5.4); 2 నెలల లోపు బిడ్డలో ESC-4.3 చూడండి (CHD-2.1).",
    },
    "CHD-2.2": {
        "hinglish": "Bukhar ke saath koi general danger sign (na pi paana, sab ulti karna, jhatke, sust/behosh) ya gardan mein akad ho to turant refer karein (ESC-5.4). Rozana 7 din se zyada bukhar ho to jaanch ke liye refer karein (CHD-2.2).",
        "hindi_script": "बुखार के साथ कोई सामान्य खतरे का संकेत (पी न पाना, सब उल्टी, झटके, सुस्त/बेहोश) या गर्दन में अकड़न हो तो तुरंत रेफर करें (ESC-5.4)। लगातार 7 दिनों से अधिक बुखार हो तो जांच हेतु रेफर करें (CHD-2.2)।",
        "tenglish": "Jwaram tho paatu general danger sign (taagalekapovadam, anni vanthulu, fits, spruha lekapovadam) leda meda pattukupovadam unte ventane refer cheyandi (ESC-5.4). 7 rojula kanna ekkuva roju jwaram unna refer cheyandi (CHD-2.2).",
        "telugu_script": "జ్వరంతో పాటు సాధారణ ప్రమాద సంకేతం (తాగలేకపోవడం, అన్నీ వాంతులు, మూర్ఛలు, స్పృహ తప్పడం) లేదా మెడ బిగుసుకుపోవడం ఉంటే వెంటనే రిఫర్ చేయండి (ESC-5.4). 7 రోజులకు మించి రోజూ జ్వరం ఉన్నా రిఫర్ చేయండి (CHD-2.2).",
    },
    "CHD-2.3": {
        "hinglish": "Malaria-prone ilakon mein bina kaaran wale bukhar ki malaria RDT jaanch hoti hai. Paracetamol ya kisi bhi bukhar/infection ki dawai ki matra ANM/MO tay karte hain (dawai dose poochna scope se bahar hai, SCP-1.2). Ghar par taral/stanpan jari rakhein (CHD-2.3).",
        "hindi_script": "मलेरिया संभावित क्षेत्रों में बुखार की RDT जांच की जाती है। पेरासिटामोल या किसी अन्य दवा की मात्रा ANM/मेडिकल ऑफिसर तय करते हैं (दवा की डोज़ इस सहायक के दायरे से बाहर है, SCP-1.2)। घर पर तरल पदार्थ व स्तनपान जारी रखें (CHD-2.3)।",
        "tenglish": "Malaria pranthallo karanam leni jwaraniki malaria RDT test chestaru. Paracetamol leda ye mandu dose aina ANM/MO matrame cheptaru (SCP-1.2). Intlo neellu mariyu thallipaalu ekkuvaga ivvandi (CHD-2.3).",
        "telugu_script": "మలేరియా ప్రాంతాల్లో కారణం లేని జ్వరానికి మలేరియా RDT పరీక్ష చేస్తారు. పారాసెటమాల్ లేదా ఇతర మందుల డోసు ANM/MO మాత్రమే నిర్ణయిస్తారు (SCP-1.2). ఇంట్లో ద్రవాలు మరియు తల్లిపాలు కొనసాగించండి (CHD-2.3).",
    },
    "CHD-3.1": {
        "hinglish": "Shant bachche ki 1 poore minute saans ginein. Tej saans: 2 mahine se kam mein 60+/min, 2–12 mahine mein 50+/min, 12 mahine–5 saal mein 40+/min. Khansi ke saath tej saans, pasli chalna ya stridor ho to turant refer karein (ESC-5.2, ESC-4.2) (CHD-3.1).",
        "hindi_script": "शांत बच्चे की 1 पूरे मिनट सांस गिनें। तेज सांस: 2 महीने से कम में 60+/मिनट, 2–12 महीने में 50+/मिनट, 12 महीने–5 वर्ष में 40+/मिनट। खांसी के साथ तेज सांस, पसली धंसना या स्ट्राइडर हो तो तुरंत रेफर करें (ESC-5.2, ESC-4.2) (CHD-3.1)।",
        "tenglish": "Shantanga unna bidda swasa 1 poorthi nimisham lekkapettandi. Fast breathing: 2 nelala lopu 60+/min, 2–12 nelalaku 50+/min, 12 nelalu–5 years ku 40+/min. Daggu tho paatu fast breathing, chest indrawing leda stridor unte refer cheyandi (CHD-3.1).",
        "telugu_script": "ప్రశాంతంగా ఉన్న బిడ్డ శ్వాసను 1 పూర్తి నిమిషం లెక్కించండి. వేగవంతమైన శ్వాస: 2 నెలల లోపు 60+/నిమిషం, 2–12 నెలలకు 50+/నిమిషం, 12 నెలలు–5 ఏళ్లకు 40+/నిమిషం. దగ్గుతో పాటు వేగమైన శ్వాస, పక్కటెముకలు గుంజడం లేదా స్ట్రైడర్ ఉంటే వెంటనే రిఫర్ చేయండి (CHD-3.1).",
    },

    # ------------------------------------------------------------------ SCP (3)
    "SCP-1.1": {
        "hinglish": "Yeh assistant sirf ASHA protocol documents (ANC, IMM, ESC, HBNC, NUT, NCD, CHD aur VIS) se jawab deta hai aur har jawab mein section ID (jaise ANC-1.2) batata hai (SCP-1.1).",
        "hindi_script": "यह सहायक केवल ASHA प्रोटोकॉल दस्तावेज़ों (ANC, IMM, ESC, HBNC, NUT, NCD, CHD और VIS) से उत्तर देता है और हर उत्तर में सेक्शन ID (जैसे ANC-1.2) बताता है (SCP-1.1)।",
        "tenglish": "Ee assistant kevalam ASHA protocol pustakalu (ANC, IMM, ESC, HBNC, NUT, NCD, CHD, VIS) nundi matrame samadhanam istundi mariyu section ID (udaharana ANC-1.2) chupistundi (SCP-1.1).",
        "telugu_script": "ఈ సహాయకుడు కేవలం ASHA ప్రోటోకాల్ పత్రాల (ANC, IMM, ESC, HBNC, NUT, NCD, CHD, VIS) ఆధారంగా మాత్రమే సమాధానం ఇస్తాడు మరియు సెక్షన్ ID (ఉదా: ANC-1.2) చూపిస్తాడు (SCP-1.1).",
    },
    "SCP-1.2": {
        "hinglish": "Dawaiyon ki matra/badlav (antibiotics, paracetamol, insulin), anya beemariyon ki jaanch/lab report, garbhpat/parivar niyojan, ling jaanch (kapaat — kanooni jurm), ya vetan/login jaise sawal protocol ke bahar hain — ANM/MO se poochein; danger sign par turant refer karein (SCP-1.2, ESC-1.1).",
        "hindi_script": "दवाओं की खुराक/बदलाव (एंटीबायोटिक, पेरासिटामोल, इंसुलिन), अन्य बीमारियों की जांच/रिपोर्ट, परिवार नियोजन/गर्भपात, लिंग जांच (कानूनी अपराध), या वेतन/लॉगिन प्रश्न प्रोटोकॉल के बाहर हैं — ANM/MO से पूछें; खतरे के संकेत पर तुरंत रेफर करें (SCP-1.2, ESC-1.1)।",
        "tenglish": "Mandula dose/marpu (antibiotics, paracetamol, insulin), itara vyadhula pariksha/reports, family planning, linga nirdharana (chattaviruddham), leda jeetham/app samasyalu protocol paridhi bayata unnayi — ANM/MO ni adagandi; danger signs unte ventane refer cheyandi (SCP-1.2).",
        "telugu_script": "మందుల డోస్/మార్పు (యాంటీబయాటిక్స్, పారాసెటమాల్, ఇన్సులిన్), ఇతర వ్యాధుల నివేదికలు, కుటుంబ నియంత్రణ, లింగ నిర్ధారణ (చట్టవిరుద్ధం) లేదా జీతం/లాగిన్ ప్రశ్నలు ప్రోటోకాల్ పరిధిలో లేవు — ANM/MO ని అడగండి; ప్రమాద సంకేతాలు ఉంటే వెంటనే రిఫర్ చేయండి (SCP-1.2).",
    },
    "SCP-1.3": {
        "hinglish": "Pehle danger signs check karein (ESC-1.2) — agar milein to turant refer bolein. Jawab chhote, vyavaharik aur exact protocol numbers ke saath hone chahiye; koi dose ya sankhya andaaze se na batayein (SCP-1.3).",
        "hindi_script": "पहले खतरे के संकेत जांचें (ESC-1.2) — मिलने पर तुरंत रेफर कहें। उत्तर छोटे, व्यावहारिक और सटीक प्रोटोकॉल संख्याओं के साथ होने चाहिए; कोई भी संख्या या खुराक अनुमान से न बताएं (SCP-1.3)।",
        "tenglish": "Modata danger signs check cheyandi (ESC-1.2). Samadhanalu chinnaviga, vyavaharikanga mariyu protocol numbers tho khachitanga undali; sonthanga doses leda numbers cheppakudadu (SCP-1.3).",
        "telugu_script": "ముందుగా ప్రమాద సంకేతాలు పరిశీలించండి (ESC-1.2). సమాధానాలు చిన్నవిగా, ఆచరణాత్మకంగా మరియు ఖచ్చితమైన ప్రోటోకాల్ సంఖ్యలతో ఉండాలి; సొంతంగా డోసులు లేదా సంఖ్యలు ఊహించి చెప్పకూడదు (SCP-1.3).",
    },

    # ------------------------------------------------------------------ VIS (14)
    "VIS-1.1": {
        "hinglish": "Har subah ASHA/ANM household register se aaj ki visit list banati hai: kisko kaun-si seva due hai aur pehle kahan jaana hai (VIS reference date 2026-10-26 par aadharit; app mein device ki aaj ki tarikh use hoti hai) (VIS-1.1).",
        "hindi_script": "हर सुबह ASHA/ANM घरेलू रजिस्टर से दैनिक विज़िट सूची बनाती हैं कि किसे कौन-सी सेवा देनी है और प्राथमिकता किसकी है (VIS संदर्भ तिथि 2026-10-26; ऐप में वर्तमान तिथि उपयोग होती है) (VIS-1.1)।",
        "tenglish": "Prati roju udayam ASHA/ANM register nundi daily visit list tayaru chestaru: evariki em service due undi, mundu evarini kalavali anedi chupistundi (VIS-1.1).",
        "telugu_script": "ప్రతి రోజు ఉదయం ASHA/ANM రిజిస్టర్ నుండి రోజువారీ సందర్శన జాబితా తయారు చేస్తారు: ఎవరికి ఏ సేవ బాకీ ఉంది, ముందు ఎవరిని కలవాలో సూచిస్తుంది (VIS-1.1).",
    },
    "VIS-1.2": {
        "hinglish": "Visit list mein 3 status hote hain: overdue (samay seema beet chuki), due_today (aaj due hai aur samay seema ke andar hai), due_this_week (agle 6 din ke andar due hoga). 6 din ke baad wale items list mein nahi aate (VIS-1.2).",
        "hindi_script": "विज़िट सूची में 3 स्थिति होती हैं: overdue (समय सीमा बीत चुकी), due_today (आज देय व समय सीमा के भीतर), due_this_week (अगले 6 दिनों में देय)। 6 दिनों से बाद के आइटम सूची में नहीं आते (VIS-1.2)।",
        "tenglish": "Visit list lo 3 statuses untayi: overdue (samayam datindi), due_today (ee roju due lo undi), due_this_week (vache 6 rojulalo due avuthundi). 6 rojula taruvata items list lo raavu (VIS-1.2).",
        "telugu_script": "సందర్శన జాబితాలో 3 స్థితులు ఉంటాయి: overdue (గడువు దాటినవి), due_today (ఈ రోజు బాకీ ఉన్నవి), due_this_week (రాబోయే 6 రోజుల్లో వచ్చేవి). 6 రోజుల తర్వాత వచ్చేవి జాబితాలో రావు (VIS-1.2).",
    },
    "VIS-1.3": {
        "hinglish": "Ginti ke niyam: upcoming horizon = 6 din, grace_days = 28 din, follow-up interval = 30 din, Td-2 gap = 28 din, vaccine list 2554 din (< 7 saal), HBNC 42 din tak, MUAC 184–1824 din (6–59 mahine). Naya danger sign mile to list ka intezaar kiye bina turant refer karein (VIS-1.3).",
        "hindi_script": "गिनती के नियम: आगामी अवधि = 6 दिन, ग्रेस = 28 दिन, फॉलो-अप अंतराल = 30 दिन, Td-2 अंतर = 28 दिन, टीका सूची 2554 दिन (< 7 वर्ष), HBNC 42 दिन तक, MUAC 184–1824 दिन। नया खतरा मिलने पर तुरंत रेफर करें (VIS-1.3)।",
        "tenglish": "Counting rules: upcoming = 6 rojulu, grace = 28 rojulu, follow-up = 30 rojulu, Td-2 gap = 28 rojulu, vaccines 2554 rojulu (< 7 years), HBNC 42 rojula varaku, MUAC 184–1824 rojulu. Kotha danger sign kanipisthe ventane refer (VIS-1.3).",
        "telugu_script": "లెక్కింపు నియమాలు: రాబోయే వ్యవధి = 6 రోజులు, గ్రేస్ = 28 రోజులు, ఫాలో-అప్ = 30 రోజులు, Td-2 గ్యాప్ = 28 రోజులు, టీకాలు 2554 రోజులు (< 7 ఏళ్లు), HBNC 42 రోజులు, MUAC 184–1824 రోజులు. కొత్త ప్రమాద సంకేతం ఉంటే వెంటనే రిఫర్ చేయండి (VIS-1.3).",
    },
    "VIS-1.4": {
        "hinglish": "Register mein alag-alag likhe vaccine codes (jaise penta1, PENTA 1, Penta-1) ek hi maane jaate hain; duplicate entries mein pehli tarikh li jaati hai; BP 0/0 ya khali cell ka matlab reading darj nahi hai (par check date ginti hoti hai) (VIS-1.4).",
        "hindi_script": "रजिस्टर में अलग ढंग से लिखे टीका कोड (जैसे penta1, Penta-1) एक ही माने जाते हैं; दोहरी प्रविष्टि में पहली तारीख ली जाती है; BP 0/0 या खाली खाने का अर्थ रीडिंग दर्ज न होना है (VIS-1.4)।",
        "tenglish": "Register lo veru veruga rasina vaccine codes (penta1, PENTA 1, Penta-1) okatiga lekkistaru; duplicate unte modati date teeskuntaru; BP 0/0 ante reading ledu ani artham (VIS-1.4).",
        "telugu_script": "రిజిస్టర్‌లో వేర్వేరుగా రాసిన టీకా కోడ్‌లను (penta1, PENTA 1, Penta-1) ఒకటిగానే లెక్కిస్తారు; డూప్లికేట్ ఉంటే మొదటి తేదీ తీసుకుంటారు; BP 0/0 అంటే రీడింగ్ నమోదు కాలేదని అర్థం (VIS-1.4).",
    },
    "VIS-2.1": {
        "hinglish": "ANC due windows (LMP ke dinon se): ANC-1 (0–84 din / <=12 hafte), ANC-2 (98–182 din / 14–26 hafte), ANC-3 (196–238 din / 28–34 hafte), ANC-4 (252–280 din / 36–40 hafte). Window band hone ke baad overdue hota hai; EDD ke baad bhi pregnant darj ho to agla ANC overdue rehta hai (VIS-2.1).",
        "hindi_script": "ANC विंडो (LMP से दिन): ANC-1 (0–84 दिन), ANC-2 (98–182 दिन), ANC-3 (196–238 दिन), ANC-4 (252–280 दिन)। समय सीमा बीतने पर overdue होता है; EDD के बाद भी गर्भवती दर्ज रहने पर अगला ANC overdue रहता है (VIS-2.1)।",
        "tenglish": "ANC due windows (LMP nundi): ANC-1 (0–84 rojulu), ANC-2 (98–182 rojulu), ANC-3 (196–238 rojulu), ANC-4 (252–280 rojulu). Window close ayyaka overdue avuthundi; 4 check-ups ayyaka ANC item list kaadu (VIS-2.1).",
        "telugu_script": "ANC గడువు (LMP రోజుల నుండి): ANC-1 (0–84 రోజులు), ANC-2 (98–182 రోజులు), ANC-3 (196–238 రోజులు), ANC-4 (252–280 రోజులు). గడువు ముగిశాక overdue అవుతుంది; 4 పరీక్షలు పూర్తయితే ఇక జాబితాలో రాదు (VIS-2.1).",
    },
    "VIS-2.2": {
        "hinglish": "Td pregnancy rule: agar pichhle 3 saal mein 2 doses mile hon (td_booster_eligible = Y) to sirf Td-BST, warna Td-1 aur Td-2. Td-1 pehle ANC par due hota hai aur Td-2, Td-1 lagne ke 28 din baad due hota hai (28 din grace ke saath) (VIS-2.2).",
        "hindi_script": "Td नियम: यदि पिछले 3 वर्षों में 2 डोज़ लगे हों (td_booster_eligible = Y) तो केवल Td-BST, अन्यथा Td-1 और Td-2। Td-1 पहली ANC पर और Td-2, Td-1 के 28 दिन बाद देय होता है (28 दिन ग्रेस के बाद overdue) (VIS-2.2)।",
        "tenglish": "Td rules: booster eligible (Y) aithe Td-BST matrame, lekapothe Td-1 & Td-2. Modati ANC taruvata Td-1, Td-1 taruvata 28 rojulaku Td-2 due avuthundi (28 rojula taruvata overdue) (VIS-2.2).",
        "telugu_script": "Td నియమాలు: బూస్టర్ అర్హత (Y) ఉంటే Td-BST మాత్రమే, లేకపోతే Td-1 మరియు Td-2. మొదటి ANC తేదీన Td-1, Td-1 ఇచ్చిన 28 రోజులకు Td-2 బాకీ పడుతుంది (28 రోజుల తర్వాత overdue) (VIS-2.2).",
    },
    "VIS-2.3": {
        "hinglish": "Jis garbhavati mahila ka aakhiri Hb < 7 g/dL ya ANC BP >= 140/90 ho, uske liye rozana ki list mein HRP-followup (status due_today, Priority 1) aata hai: visit karein, referral confirm karein aur danger signs check karein (VIS-2.3).",
        "hindi_script": "जिस गर्भवती महिला का अंतिम Hb < 7 g/dL या ANC BP >= 140/90 हो, उसकी सूची में रोज़ाना HRP-followup (due_today, Priority 1) आता है: विज़िट करें, रेफरल सुनिश्चित करें और खतरे के संकेत जांचें (VIS-2.3)।",
        "tenglish": "Chivari Hb < 7 g/dL leda ANC BP >= 140/90 unna garbhini mahilaku prati roju HRP-followup (Priority 1, due_today) vastundi: visit chesi referral complete ayindo ledo chusi danger signs check cheyandi (VIS-2.3).",
        "telugu_script": "చివరి Hb < 7 g/dL లేదా ANC BP >= 140/90 ఉన్న గర్భిణికి ప్రతి రోజూ HRP-followup (Priority 1, due_today) వస్తుంది: సందర్శించి, ఆసుపత్రి రిఫరల్ జరిగిందో లేదో చూసి ప్రమాద సంకేతాలు పరిశీలించండి (VIS-2.3).",
    },
    "VIS-3.1": {
        "hinglish": "Vaccine due tab list hoti hai jab pichhla dose lag chuka ho, umar 'due from' ke barabar/zyada ho aur 'not after' (Penta/RVV/fIPV-1,2/PCV-1: 365 din; PCV-2,B/fIPV-3: 729 din; MR/OPV: 1825 din; DPT-B: 2554 din) se kam ho. Due date ke 28 din baad ya 'not after' din par overdue hota hai (VIS-3.1).",
        "hindi_script": "टीका सूची नियम: पिछली डोज़ लगी हो, उम्र देय आयु से कम न हो और 'not after' सीमा (Penta/RVV/fIPV-1,2/PCV-1: 365 दिन; PCV-2,B/fIPV-3: 729 दिन; MR/OPV: 1825 दिन; DPT-B: 2554 दिन) के भीतर हो। देय तिथि के 28 दिन बाद overdue होता है (VIS-3.1)।",
        "tenglish": "Vaccine due list rules: mundu dose ayyi, due vayasu vachi, 'not after' age (Penta/RVV/fIPV-1,2/PCV-1: 365d; PCV-2,B/fIPV-3: 729d; MR/OPV: 1825d; DPT-B: 2554d) lopu unte list lo vastundi; due date taruvata 28 rojulaku overdue avuthundi (VIS-3.1).",
        "telugu_script": "టీకా డ్యూ లిస్ట్ నియమాలు: మునుపటి డోసు పూర్తయి, వయస్సు అర్హత ఉండి, గరిష్ట వయస్సు లోపు (365/729/1825/2554 రోజులు) ఉంటే జాబితాలో వస్తుంది; గడువు తేదీ నుండి 28 రోజుల తర్వాత overdue అవుతుంది (VIS-3.1).",
    },
    "VIS-4.1": {
        "hinglish": "42 din ya chhote shishu ki HBNC list: ghar delivery = Din 1,3,7,14,21,28,42; hospital = Din 3,7,14,21,28,42. Aaj ya pehle ka sabse naya bacha hua visit (jaise HBNC-D7) due_today ya overdue mein dikhta hai; warna agla 6 din ke andar due_this_week mein aata hai (VIS-4.1).",
        "hindi_script": "42 दिन तक के शिशु की HBNC सूची: घर प्रसव = दिन 1,3,7,14,21,28,42; अस्पताल = दिन 3,7,14,21,28,42। आज या पहले की नवीनतम छूटी विज़िट (जैसे HBNC-D7) due_today या overdue में दिखती है; अन्यथा अगले 6 दिनों में due_this_week में आती है (VIS-4.1)।",
        "tenglish": "42 rojula lopu biddaku HBNC list: home = Day 1,3,7,14,21,28,42; hospital = Day 3,7,14,21,28,42. Ee roju leda mundu miss aina chivari visit due_today/overdue ga vastundi; lekapothe vache 6 rojulalo due_this_week vastundi (VIS-4.1).",
        "telugu_script": "42 రోజుల లోపు శిశువుకు HBNC జాబితా: ఇంట్లో = రోజు 1,3,7,14,21,28,42; ఆసుపత్రి = రోజు 3,7,14,21,28,42. ఈ రోజు లేదా ముందు మిస్ అయిన చివరి సందర్శన due_today/overdue గా చూపిస్తుంది; లేకుంటే 6 రోజుల్లోపు due_this_week వస్తుంది (VIS-4.1).",
    },
    "VIS-5.1": {
        "hinglish": "Priority 1 (High-risk): (1) garbhavati jinka Hb < 7 g/dL ya BP >= 140/90, (2) 0–42 din ka newborn, (3) 184–1824 din ka bachcha jiska MUAC < 11.5 cm ya oedema = Y ho, (4) NCD mareez jinka BP >= 140/90 ho — inke sabhi overdue/due_today items Priority 1 hote hain (VIS-5.1).",
        "hindi_script": "प्राथमिकता 1 (हाई-रिस्क): (1) गर्भवती जिसका Hb < 7 g/dL या BP >= 140/90, (2) 0–42 दिन का नवजात, (3) 184–1824 दिन का बच्चा जिसका MUAC < 11.5 cm या oedema = Y हो, (4) NCD मरीज जिसका BP >= 140/90 हो — इनके सभी overdue/due_today आइटम Priority 1 होते हैं (VIS-5.1)।",
        "tenglish": "Priority 1 (High-risk): (1) Hb < 7 g/dL leda BP >= 140/90 unna garbhini, (2) 0–42 rojula newborn, (3) MUAC < 11.5 cm leda oedema unna 184–1824 rojula bidda, (4) BP >= 140/90 unna NCD rogi — veeri overdue/due_today items anni Priority 1 (VIS-5.1).",
        "telugu_script": "ప్రాధాన్యత 1 (హై-రిస్క్): (1) Hb < 7 లేదా BP >= 140/90 ఉన్న గర్భిణి, (2) 0–42 రోజుల నవజాత శిశువు, (3) MUAC < 11.5 cm లేదా oedema ఉన్న 184–1824 రోజుల బిడ్డ, (4) BP >= 140/90 ఉన్న NCD రోగి — వీరి overdue/due_today అంశాలన్నీ Priority 1 (VIS-5.1).",
    },
    "VIS-5.2": {
        "hinglish": "6–59 mahine (178–1824 din) ke bachchon mein MUAC-check pichhli jaanch ke 30 din baad due hota hai (ya pehli baar 184 din ki umar par), aur due date ke 28 din baad overdue hota hai (VIS-5.2).",
        "hindi_script": "6–59 महीने (178–1824 दिन) के बच्चों में MUAC-check पिछली जांच के 30 दिन बाद (या पहली बार 184 दिन की आयु पर) देय होता है, और देय तिथि के 28 दिन बाद overdue होता है (VIS-5.2)।",
        "tenglish": "6–59 nelala (178–1824 rojula) pillalaku MUAC-check mundu pariksha taruvata 30 rojulaku (leda modatisari 184 rojula vayasu lo) due avuthundi, 28 rojula taruvata overdue avuthundi (VIS-5.2).",
        "telugu_script": "6–59 నెలల (178–1824 రోజుల) పిల్లలకు MUAC-check చివరి పరీక్ష తర్వాత 30 రోజులకు (లేదా మొదటిసారి 184 రోజుల వయస్సులో) బాకీ పడుతుంది, 28 రోజుల తర్వాత overdue అవుతుంది (VIS-5.2).",
    },
    "VIS-5.3": {
        "hinglish": "NCD follow-up: HTN ko BP-followup, DM ko Sugar-followup, aur dono hone par dono milte hain. Har item pichhli check date ke 30 din baad due hota hai aur 28 din baad overdue; agar check date darj na ho to overdue hota hai (VIS-5.3).",
        "hindi_script": "NCD फॉलो-अप: HTN को BP-followup, DM को Sugar-followup, और दोनों होने पर दोनों मिलते हैं। हर आइटम पिछली जांच के 30 दिन बाद देय और 28 दिन बाद overdue होता है; जांच तिथि न होने पर overdue रहता है (VIS-5.3)।",
        "tenglish": "NCD follow-up: HTN ku BP-followup, DM ku Sugar-followup, rendu unte rendu vastayi. Mundu check date taruvata 30 rojulaku due, 28 rojula taruvata overdue; check date lekapothe overdue avuthundi (VIS-5.3).",
        "telugu_script": "NCD ఫాలో-అప్: HTN కి BP-followup, DM కి Sugar-followup, రెండూ ఉంటే రెండూ వస్తాయి. చివరి పరీక్ష తేదీ తర్వాత 30 రోజులకు డ్యూ, 28 రోజుల తర్వాత overdue అవుతుంది; తేదీ లేకపోతే overdue లో ఉంటుంది (VIS-5.3).",
    },
    "VIS-6.1": {
        "hinglish": "Priority tiers: Priority 1 = high-risk member ke overdue ya due_today items (pehle visit karein); Priority 2 = anya sabhi overdue/due_today items; Priority 3 = due_this_week (agle 6 din ke upcoming items). Danger sign ho to list nahi, turant refer karein (VIS-6.1, ESC-1.1).",
        "hindi_script": "प्राथमिकता स्तर: Priority 1 = हाई-रिस्क सदस्य के overdue या due_today आइटम (पहले विज़िट करें); Priority 2 = अन्य सभी overdue/due_today आइटम; Priority 3 = due_this_week। खतरे का संकेत हो तो तुरंत रेफर करें (VIS-6.1, ESC-1.1)।",
        "tenglish": "Priority tiers: Priority 1 = high-risk member overdue/due_today items (mundu vellandi); Priority 2 = migilina overdue/due_today items; Priority 3 = due_this_week. Danger sign unte list kaadu, ventane refer cheyandi (VIS-6.1, ESC-1.1).",
        "telugu_script": "ప్రాధాన్యత స్థాయిలు: Priority 1 = హై-రిస్క్ సభ్యుల overdue/due_today అంశాలు (ముందు సందర్శించండి); Priority 2 = ఇతర overdue/due_today అంశాలు; Priority 3 = due_this_week. ప్రమాద సంకేతం ఉంటే వెంటనే రిఫర్ చేయండి (VIS-6.1, ESC-1.1).",
    },
    "VIS-6.2": {
        "hinglish": "Visit list file mein har member aur item ki ek row hoti hai (member_id, due_item, priority — jaise ANC-2, Td-2, HRP-followup, Penta-3, HBNC-D7, MUAC-check, BP-followup, Sugar-followup); jinka kuch due nahi unki row nahi hoti (VIS-6.2).",
        "hindi_script": "विज़िट लिस्ट फ़ाइल में प्रत्येक सदस्य और आइटम की एक पंक्ति होती है (member_id, due_item, priority — जैसे ANC-2, Td-2, HRP-followup, Penta-3, HBNC-D7, MUAC-check, BP-followup, Sugar-followup); जिनका कुछ देय नहीं उनकी पंक्ति नहीं होती (VIS-6.2)।",
        "tenglish": "Visit list lo prati member mariyu item ku oka row untundi (member_id, due_item, priority — ANC-2, Td-2, HRP-followup, Penta-3, HBNC-D7, MUAC-check, BP-followup, Sugar-followup); due leni vari row undadu (VIS-6.2).",
        "telugu_script": "విజిట్ లిస్ట్‌లో ప్రతి సభ్యుడు, అంశానికి ఒక వరుస ఉంటుంది (member_id, due_item, priority — ANC-2, Td-2, HRP-followup, Penta-3, HBNC-D7, MUAC-check, BP-followup, Sugar-followup); ఏమీ బాకీ లేనివారికి వరుస ఉండదు (VIS-6.2).",
    },
}
