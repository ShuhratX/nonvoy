# -*- coding: utf-8 -*-
"""Video qo'llanma sahnalari: sarlavha, ekrandagi punktlar, ovozli matn, suratlar."""

SCENES = [
    dict(id="00", title="Nonvoy — korxona admini uchun qo‘llanma", card=True,
         bullets=["Ishlab chiqarish, sotuv, kassa va ish haqi hisobi", "Telefon va kompyuterda ishlaydi", "Bu videoda: admin bajaradigan barcha ishlar"],
         text="Assalomu alaykum! Bu videoda Nonvoy dasturidan korxona admini sifatida qanday foydalanishni bosqichma-bosqich ko‘rsatamiz. "
              "Nonvoy — nonvoyxona uchun xamir jarayonlari, tannarx, sotuv, kassa, ish haqi, mijoz va ta’minotchi qarzlarini yuritadigan dastur.",
         shots=[]),

    dict(id="01", title="1. Tizimga kirish",
         bullets=["Telefon raqam va PIN kod bilan kiriladi", "Login va PIN asosiy admindan olinadi", "5 marta xato PIN — 5 daqiqa kutiladi"],
         text="Dasturga kirish uchun telefon raqamingiz va PIN kodingizni kiriting, so‘ng Kirish tugmasini bosing. "
              "Korxona admini hisobini asosiy admin ochib beradi. PIN kod besh marta noto‘g‘ri terilsa, besh daqiqa kutish kerak bo‘ladi.",
         shots=["01_login_empty", "01_login_filled"]),

    dict(id="02", title="2. Asosiy sahifa",
         bullets=["Bugungi sof foyda, tushum va tannarx", "Sotilgan non, ombordagi non, kassa", "Jarayonlar oqimi va so‘nggi savdolar", "Pastdagi menyu: Asosiy, Xamirlar, Sotuv, Kassa"],
         text="Kirgandan so‘ng asosiy sahifa ochiladi. Yuqorida bugungi sof foyda, tushum va tannarx ko‘rinadi. "
              "Undan pastda sotilgan non, sotuvda qolgan non va jarayondagi xamirlar soni. "
              "Jarayonlar oqimida har bir bosqichda nechta xamir turgani ko‘rinadi, kartochkani bossangiz shu bo‘limga o‘tasiz. "
              "Pastdagi menyu orqali Xamirlar, Sotuv, Kassa va boshqa bo‘limlarga o‘tiladi.",
         shots=["02_home_top", "02_home_flow", "02_home_bottom"]),

    dict(id="03", title="3. Korxona sozlamalari",
         bullets=["Korxona nomi", "Vositachi orqali sotuv — yoqish/o‘chirish", "Qarzga sotish — yoqish/o‘chirish", "Kassaning boshlang‘ich qoldig‘i", "Issiqlik (1 kg un) va gaz/o‘tin (1 non) xarajati"],
         text="Ishni boshlashdan oldin sozlamalarni to‘g‘rilang. Yuqori o‘ng burchakdagi tishli g‘ildirak belgisini bosing. "
              "Bu yerda korxona nomi, vositachi orqali sotuv va qarzga sotish bo‘limlarini yoqish yoki o‘chirish mumkin. "
              "Kassaning boshlang‘ich qoldig‘ini, bir kilogramm un uchun issiqlik va bir dona non uchun gaz yoki o‘tin xarajatini kiriting. "
              "Bu raqamlar tannarx hisobiga qo‘shiladi.",
         shots=["03_settings"]),

    dict(id="04", title="4. Sotuv narxlari va retsept",
         bullets=["Har bir non turi narxi", "Tannarx va 1 non foydasi darhol ko‘rinadi", "Yangi non turi qo‘shish", "Retsept: 1 kg un uchun xomashyo, 1 kg undan necha non"],
         text="Narxlar tugmasi orqali har bir non turining sotuv narxini belgilaysiz. Narx yonida tannarx va bitta nondan qancha foyda qolishi darhol ko‘rinadi. "
              "Yangi narx keyingi savdolarga qo‘llanadi. Shu oynaning pastida yangi non turi qo‘shish mumkin. "
              "Retsept havolasini bossangiz, bir kilogramm un uchun qancha xomashyo ketishi va bir kilogramm undan nechta non chiqishini kiritasiz. "
              "Yangi xamir qorilganda xomashyo shu retsept bo‘yicha avtomatik hisoblanadi.",
         shots=["04_prices", "05_recipe"]),

    dict(id="05", title="5. Xodimlarni qo‘shish",
         bullets=["Kassa → Xodimlar → + Yangi xodim", "Rol: xamirchi, zuvalachi, yopuvchi, sotuvchi", "Har bir xamir uchun haqi", "Telefon va PIN — xodim shu bilan kiradi", "Faol emas deb belgilash mumkin"],
         text="Xodimlar Kassa bo‘limida joylashgan. Yangi xodim havolasini bosib, ism familiyasini, rolini va har bir xamir uchun haqini kiriting. "
              "Rollar: xamirchi, zuvalachi, yopuvchi va sotuvchi. Telefon raqam va PIN kod bersangiz, xodim o‘z telefonidan dasturga kira oladi. "
              "Xodim kartochkasini ochib, uning shu oydagi xamirlari, olgan puli va umumiy hisobini ko‘rasiz. "
              "Ishdan ketgan xodimni faol emas deb belgilang — u dasturga kira olmaydi.",
         shots=["06_workers", "07_new_worker", "07_worker_card"]),

    dict(id="06", title="6. Yangi xamir qorish",
         bullets=["Asosiy sahifa → Yangi xamir", "Non turi, ishchilar, un miqdori", "Kutilgan non soni", "Xamir tarkibi retseptdan to‘ladi"],
         text="Yangi xamir tugmasini bosing. Non turini, xamirda qatnashadigan ishchilarni tanlang va un miqdorini kiriting. "
              "Kutilgan non soni va xamir tarkibi retsept bo‘yicha o‘zi to‘ladi, kerak bo‘lsa o‘zgartirishingiz mumkin. "
              "Xamir qorildi tugmasini bosganingizda xamir birinchi bosqichga yoziladi va xomashyo ombordan ayriladi.",
         shots=["08_new_batch", "08_new_batch_bottom"]),

    dict(id="07", title="7. Xamir bosqichlari",
         bullets=["Qorish → Oshirish → Zuvala → Pishirish → Sotuv", "Har bosqich xarajati tannarxga qo‘shiladi", "Pishirishda brak kiritiladi", "Filtr: Jarayonda, Sotuvda, Yakunlangan"],
         text="Xamirlar bo‘limida barcha xamirlar ro‘yxati turadi. Ularni jarayonda, sotuvda yoki yakunlangan deb saralash mumkin. "
              "Xamirni ochsangiz, bir non tannarxi, sotuv narxi va bosqichlar ko‘rinadi. Har bir bosqich xarajati tannarxga yig‘ilib boradi. "
              "Keyingi bosqichga o‘tkazish tugmasini bosib, shu bosqich xarajatlarini tasdiqlaysiz. Pishirish bosqichida brak, ya’ni kuygan yoki yaroqsiz non soni kiritiladi. "
              "Odatda bosqichlarni xodimlarning o‘zi o‘z telefonidan tasdiqlaydi.",
         shots=["09_prod", "10_batch", "10_batch_costs", "11_advance"]),

    dict(id="08", title="8. Xamirni bo‘lish",
         bullets=["Bir xamirdan ikki xil non", "Ajratiladigan qism foizda", "Xarajat va ish haqi ulushga qarab bo‘linadi"],
         text="Agar bitta xamirdan ikki xil non qilmoqchi bo‘lsangiz, xamirni bo‘lish tugmasidan foydalaning. "
              "Ajratiladigan qism foizini va yangi non turini tanlang. Shu paytgacha bo‘lgan xarajat, xomashyo va ish haqi ulushga qarab bo‘linadi.",
         shots=["12_split"]),

    dict(id="09", title="9. Xamir natijasi",
         bullets=["Pishdi, brak, sotildi, qoldi", "Tushum, tannarx, sof foyda", "Sotuv narxini shu xamir yoki butun tur uchun o‘zgartirish"],
         text="Pishgan xamir sahifasida nechta non pishgani, brak, sotilgani va qolgani ko‘rinadi. "
              "Shu xamirdan tushgan tushum, tannarx va sof foyda alohida hisoblanadi. "
              "Sotuv narxini faqat shu xamir uchun yoki shu turdagi barcha nonlar uchun o‘zgartirish mumkin.",
         shots=["13_batch_result"]),

    dict(id="10", title="10. Non sotish",
         bullets=["Qaysi xamirdan, soni, narxi", "Savdo kanali: to‘g‘ridan-to‘g‘ri yoki vositachi", "To‘lov: naqd yoki qarzga", "Qarzga — mijoz tanlanadi, qisman to‘lov mumkin"],
         text="Non sotish uchun pastdagi savat tugmasini yoki Non sotish tugmasini bosing. Qaysi xamirdan, nechta va qanday narxda sotilganini kiriting. "
              "Vositachi orqali sotilsa, vositachini tanlang — uning haqi avtomatik hisoblanadi. "
              "To‘lov turida naqd yoki qarzga tanlanadi. Qarzga sotilganda mijozni tanlaysiz va hozir to‘langan summani kiritasiz. "
              "Esda tuting: qarzga yozilgan summa kassaga kirmaydi.",
         shots=["14_sell", "14_sell_debt"]),

    dict(id="11", title="11. Sotuv va mijozlar qarzi",
         bullets=["Bugungi tushum, sotilgan non, sof foyda", "Mijozlarning umumiy qarzi", "Mijoz kartochkasi: qarz chegarasi, harakatlar", "Qarz to‘lovini qabul qilish"],
         text="Sotuv bo‘limida bugungi tushum, sotilgan non soni va sof foyda turadi. Pastda mijozlar qarzi bloki bor. "
              "Mijozlar ro‘yxatida har bir mijozning qarzi ko‘rinadi, qarz chegarasidan oshganlar qizil bilan belgilanadi. "
              "Mijoz kartochkasini ochib, uning harakatlarini ko‘rasiz va qarz to‘lovini qabul qilasiz. To‘lov kassaga kirim bo‘lib yoziladi.",
         shots=["15_sales", "16_customers", "16_customer_card"]),

    dict(id="12", title="12. Vositachilar",
         bullets=["Vositachi orqali bugungi savdo", "Har bir vositachi reytingi va haqi", "Yangi vositachi qo‘shish"],
         text="Agar vositachi orqali sotuv yoqilgan bo‘lsa, Vositachilar bo‘limi paydo bo‘ladi. "
              "Bu yerda vositachilar orqali bugun qancha sotilgani, ularga to‘lanadigan haq va sizga qolgan foyda ko‘rinadi. "
              "Har bir vositachining reytingi va kodi ham shu yerda.",
         shots=["17_mediators", "17_mediator_card"]),

    dict(id="13", title="13. Kassa",
         bullets=["Kun boshidagi qoldiq, kirim, chiqim", "Ishchiga pul berish: avans, oylik, bonus", "Boshqa chiqim: egasiga, ijara, kommunal…", "Bugungi kassa harakati ro‘yxati"],
         text="Kassa bo‘limida kassadagi pul, kun boshidagi qoldiq, kirim va chiqim ko‘rinadi. "
              "Ishchiga pul berish tugmasi orqali avans, oylik yoki bonus berasiz — summa ishchining hisobidan ayriladi. "
              "Egasiga topshirilgan pul, ijara, kommunal to‘lovlar kabi boshqa chiqimlar alohida tugma orqali yoziladi. "
              "Kassadagi puldan ko‘p summa berib bo‘lmaydi.",
         shots=["18_kassa", "19_pay", "20_expense", "18_kassa_ops"]),

    dict(id="14", title="14. Ta’minot va xomashyo ombori",
         bullets=["Ta’minotchilarga qarzimiz", "Xomashyo qoldig‘i va necha kunga yetishi", "Xarid: naqd yoki qarzga", "Xarid narxi xomashyoning yangi narxi bo‘ladi"],
         text="Ta’minot bo‘limida ta’minotchilarga qancha qarzdor ekanligingiz va xomashyo ombori ko‘rinadi. "
              "Har bir xomashyoning qoldig‘i va taxminan necha kunga yetishi yoziladi, kam qolganlari qizil rangda. "
              "Xarid tugmasini bosib, ta’minotchini, mahsulotlarni, miqdor va narxni kiriting. To‘lov naqd yoki qarzga bo‘lishi mumkin. "
              "Xarid narxi shu xomashyoning yangi narxi bo‘ladi va keyingi tannarx hisobiga ta’sir qiladi.",
         shots=["21_supply", "21_supplier_card", "22_purchase"]),

    dict(id="15", title="15. Tayyor non ombori",
         bullets=["Sotuvga tayyor non soni", "Non turlari bo‘yicha qoldiq", "Tayyorlanayotgan partiyalar"],
         text="Ombor sahifasida sotuvga tayyor non soni, bugun yopilgan va sotilgan non, hamda tayyorlanayotgan nonlar ko‘rinadi. "
              "Har bir partiyadan to‘g‘ridan-to‘g‘ri sotish mumkin.",
         shots=["23_stock"]),

    dict(id="16", title="16. Oylik hisobot",
         bullets=["Oy bo‘yicha sof foyda, tushum, tannarx", "Har bir ishchi: ishladi, oldi, qoldiq", "Mijozlar va ta’minotchilar qarzi", "Kassa harakati jami"],
         text="Oylik hisobotni Kassa bo‘limidan ochasiz. Yuqoridagi strelkalar bilan oylarni almashtirish mumkin. "
              "Hisobotda oy bo‘yicha sof foyda, har bir ishchi qancha ishlab topgani va qancha olgani, oy oxirida kimga qancha to‘lanishi kerakligi ko‘rsatiladi. "
              "Pastda mijozlar qarzi, ta’minotchilarga qarz va kassa harakati jamlangan.",
         shots=["24_report", "24_report_bottom"]),

    dict(id="17", title="17. Xodimlar nimani ko‘radi",
         bullets=["Xodim faqat o‘z vazifalarini ko‘radi", "Tannarx, foyda va kassa xodimlarga yopiq", "Sotuvchi: ombor, sotish, mijozlar"],
         text="Xodimlar o‘z telefonidan kirganda faqat o‘z vazifalarini ko‘radi. Masalan, xamirchi yangi xamir qorish va oshirishni tasdiqlaydi, "
              "sotuvchi esa ombor, sotuv va mijozlar bilan ishlaydi. Tannarx, foyda, kassa va boshqalarning ish haqi xodimlarga ko‘rinmaydi.",
         shots=["25_staff_tasks", "25_seller"]),

    dict(id="18", title="Foydali maslahatlar", card=True,
         bullets=["Telefonda: brauzer menyusi → «Bosh ekranga qo‘shish»", "Har kuni xamir bosqichlarini o‘z vaqtida tasdiqlang", "Kun oxirida kassadagi pulni tekshiring", "Oy oxirida oylik hisobot bo‘yicha ish haqini yoping"],
         text="Bir nechta maslahat. Dasturni telefonga o‘rnatish uchun brauzer menyusidan bosh ekranga qo‘shish bandini tanlang — u oddiy ilova kabi ochiladi. "
              "Xamir bosqichlarini o‘z vaqtida tasdiqlang, shunda tannarx va ombor to‘g‘ri bo‘ladi. "
              "Kun oxirida kassadagi haqiqiy pulni dasturdagi bilan solishtiring, oy oxirida esa oylik hisobot bo‘yicha ish haqini yoping. "
              "E’tiboringiz uchun rahmat!",
         shots=[]),
]
