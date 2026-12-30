<?php

declare(strict_types=1);

return [
    // [company, contact, city, state, supplies, status, message, admin note, days ago]; the two approved ones supply the catalogue
    'vendors' => [
        ['Vidya Book Distributors (Demo)', 'Ramesh Khurana', 'New Delhi', 'Delhi', 'School, college and competitive exam books of national publishers', 'approved', 'We distribute books of more than one national publisher and dispatch twice a week.', 'Payment terms: 30 days from delivery.', 240],
        ['Bright Learning Supplies (Demo)', 'Farida Contractor', 'Mumbai', 'Maharashtra', 'Stationery, calculators, bags, STEM kits and classroom supplies', 'approved', 'We stock stationery and learning products and can pack in small lots.', 'Payment terms: 15 days. Good packing quality.', 225],
        ['Little Hands Toy Works (Demo)', 'Joseph Mathew', 'Channapatna', 'Karnataka', 'Wooden Montessori toys and puzzles', 'applied', 'We make lacquered wooden toys and would like to list ten products to begin with. Samples can be sent on request.', null, 2],
        ['Sangam Prakashan (Demo)', 'Vinod Shukla', 'Prayagraj', 'Uttar Pradesh', 'Hindi medium books for State PSC and police recruitment', 'applied', 'Our Hindi guides for state exams are updated every year. Please share your terms for publishers.', null, 5],
        ['Paper Trail Mills (Demo)', 'Harpreet Gill', 'Ludhiana', 'Punjab', 'Notebooks, registers and copier paper', 'applied', 'We manufacture notebooks with custom covers for schools. Minimum lot is 500 pieces.', null, 9],
        ['Quick Gadget Hub (Demo)', 'Sanjay Lalwani', 'Surat', 'Gujarat', 'Mobile accessories', 'rejected', 'We sell mobile covers and chargers at wholesale rates.', 'Range does not fit an educational store.', 31],
    ],

    // [vendor index, days ago, status, bill number, note, [sku => qty]]; costs come from the products
    'purchases' => [
        [0, 57, 'received', 'VBD/1184', null, ['GS-BK-0001' => 80, 'GS-BK-0002' => 50, 'GS-BK-0003' => 60, 'GS-BK-0009' => 40]],
        [1, 55, 'received', 'BLS-3021', null, ['GS-ST-0001' => 60, 'GS-ST-0008' => 100, 'GS-EL-0002' => 40, 'GS-ST-0020' => 80]],
        [0, 46, 'received', 'VBD/1217', 'NCERT restock for Classes 10 to 12', ['GS-BK-0005' => 90, 'GS-BK-0026' => 80, 'GS-BK-0027' => 70, 'GS-BK-0028' => 70, 'GS-BK-0031' => 90, 'GS-BK-0032' => 80]],
        [1, 41, 'received', 'BLS-3057', null, ['GS-EL-0001' => 40, 'GS-EL-0016' => 60, 'GS-AR-0005' => 70, 'GS-AR-0006' => 50]],
        [0, 33, 'received', 'VBD/1260', null, ['GS-BK-0006' => 70, 'GS-BK-0011' => 40, 'GS-BK-0012' => 30, 'GS-BK-0014' => 40]],
        [1, 26, 'received', 'BLS-3102', 'Exam season stationery', ['GS-ST-0016' => 50, 'GS-AR-0009' => 60, 'GS-OF-0001' => 70, 'GS-AR-0010' => 40]],
        [0, 19, 'received', 'VBD/1302', null, ['GS-BK-0065' => 60, 'GS-BK-0066' => 60, 'GS-BK-0096' => 70, 'GS-BK-0098' => 40]],
        [1, 12, 'received', 'BLS-3149', null, ['GS-ST-0008' => 80, 'GS-ST-0001' => 50, 'GS-EL-0002' => 40]],
        [0, 6, 'received', 'VBD/1345', null, ['GS-BK-0001' => 70, 'GS-BK-0016' => 40, 'GS-BK-0041' => 50]],
        [0, 1, 'draft', null, 'Restock of titles that are sold out or nearly sold out', ['GS-BK-0013' => 40, 'GS-BK-0015' => 40, 'GS-BK-0034' => 50, 'GS-BK-0040' => 60, 'GS-BK-0090' => 15]],
        [1, 0, 'draft', null, 'Low-stock items for next week', ['GS-ST-0030' => 40]],
    ],

    // [purchase index, days after the purchase, share of the bill in percent, method]
    'payouts' => [
        [0, 24, 100, 'Bank transfer'], [1, 14, 100, 'Bank transfer'], [2, 27, 100, 'Bank transfer'], [3, 13, 100, 'UPI'],
        [4, 28, 50, 'Bank transfer'], [5, 15, 100, 'Bank transfer'], [6, 16, 40, 'Bank transfer'],
    ],

    // [category, amount, note, day of the month] for each of the last three months
    'monthly_expenses' => [
        ['Rent', '14000', 'Store room and packing area', 3],
        ['Salaries', '36000', 'Packing and customer support', 5],
        ['Software', '1499', 'Hosting, e-mail and domain', 7],
        ['Shipping', '6850', 'Courier bill, first half', 16],
        ['Marketing', '5200', 'Exam season campaign', 18],
        ['Other', '2380', 'Cartons, tape and labels', 21],
        ['Shipping', '7420', 'Courier bill, second half', 27],
    ],

    // [name, subject, message, status, admin note, days ago, quote an order of the customer]
    'messages' => [
        ['Ankit Tiwari', 'When will the UP Police guide be back?', 'Namaste, I need three copies of the UP Police Constable Guide in Hindi for our study group. Will the new edition come this month?', 'new', null, 0, false],
        ['Neha Gupta', 'Bill with school name', 'I ordered notebooks for our school yesterday. Can the invoice show the name of the school? We need it for reimbursement.', 'new', null, 1, true],
        ['Hitesh Borah', 'Delivery time to Guwahati', 'How many days does express delivery take to Guwahati at present? I need a calculator before my semester exam.', 'new', null, 1, false],
        ['Lakshmi Iyer', 'Is the globe suitable for Class 4?', 'I would like to gift the illuminated globe to my daughter who is in Class 4. Are the country names easy to read, and is an adapter included?', 'replied', 'Explained the size of the names and the power supply.', 4, false],
        ['Rajesh Meena', 'Wrong edition received', 'The parcel had last year’s edition instead of the one shown on the site. I have already raised a return, please check.', 'replied', 'Return approved, customer informed by phone.', 7, true],
        ['Tanvi Deshmukh', 'E-book does not open on my old phone', 'The PDF downloads, but my phone shows an error. It opens on the laptop. Which app should I use?', 'closed', 'PDF reader was outdated. Solved.', 12, false],
        ['Biswajit Mohanty', 'Suggestion: Odia medium books', 'Please add Class 9 and 10 books in Odia medium. Many students here would order them.', 'closed', 'Passed on to the catalogue team.', 18, false],
        ['Kritika Malhotra', 'Gift wrapping', 'Do you offer gift wrapping for the art combo? It is for my niece’s birthday next week.', 'closed', 'The combo comes in a gift-ready box.', 24, false],
        ['Gaurav Chauhan', 'Thank you', 'The microscope arrived well packed and my son is very happy with it. Just wanted to say thanks to the packing team.', 'closed', null, 33, false],
    ],

    // Quotations. customer = name from people.php or null for a visitor; items: [sku or null, description or null, qty, quoted price or null]
    'quotes' => [
        ['kind' => 'bulk_order', 'customer' => 'Ananya Verma', 'institution' => 'Sunrise Public School (Demo)', 'type' => 'School', 'contact' => 'Ananya Verma', 'designation' => 'Librarian', 'city' => 'Noida', 'state' => 'Uttar Pradesh', 'pincode' => '201301', 'requirement' => 'Library copies and class sets for the coming session. Please quote with delivery to the school.', 'qty' => 110, 'budget' => '40000', 'status' => 'quoted', 'message' => 'Thank you for your enquiry. Prices include GST and delivery to Noida. We can dispatch within 5 working days after your confirmation.', 'days' => 6, 'needed' => 30, 'items' => [['GS-BK-0098', null, 40, '315.00'], ['GS-BK-0096', null, 30, '149.00'], ['GS-BK-0110', null, 40, '135.00']]],
        ['kind' => 'bulk_order', 'customer' => null, 'institution' => 'Greenfield Academy (Demo)', 'type' => 'School', 'contact' => 'Alok Srivastava', 'designation' => 'Administrator', 'city' => 'Kanpur', 'state' => 'Uttar Pradesh', 'pincode' => '208001', 'requirement' => 'Notebooks and geometry boxes for Classes 6 to 8, about 240 students. Is printing of the school name on the notebook cover possible?', 'qty' => 1440, 'budget' => '60000', 'status' => 'new', 'days' => 0, 'needed' => 45, 'items' => [['GS-ST-0002', null, 1200, null], ['GS-ST-0015', null, 240, null]]],
        ['kind' => 'lab_stem_kits', 'customer' => null, 'institution' => 'Navdeep Senior Secondary School (Demo)', 'type' => 'School', 'contact' => 'Rekha Chaudhary', 'designation' => 'Physics teacher', 'city' => 'Hisar', 'state' => 'Haryana', 'pincode' => '125001', 'requirement' => 'We are setting up a robotics corner for Classes 8 to 10. Please suggest kits for eight groups of four students, with spare parts.', 'qty' => 24, 'budget' => '45000', 'status' => 'new', 'days' => 1, 'needed' => 40, 'items' => [['GS-SK-0001', null, 8, null], ['GS-SK-0013', null, 8, null], [null, 'Spare motors and sensors', 8, null]]],
        ['kind' => 'custom_book_sets', 'customer' => null, 'institution' => 'Lakshya Coaching Centre (Demo)', 'type' => 'Coaching', 'contact' => 'Devendra Solanki', 'designation' => 'Director', 'city' => 'Kota', 'state' => 'Rajasthan', 'pincode' => '324005', 'requirement' => 'Sets of quantitative aptitude, reasoning and English books for our SSC batch, packed student-wise with a name label.', 'qty' => 180, 'budget' => null, 'status' => 'reviewing', 'note' => 'Checking stock of the reasoning title with the distributor.', 'days' => 3, 'needed' => 20, 'items' => [['GS-BK-0003', null, 60, null], ['GS-BK-0008', null, 60, null], ['GS-BK-0009', null, 60, null]]],
        ['kind' => 'bulk_order', 'customer' => null, 'institution' => 'City Commerce College (Demo)', 'type' => 'College', 'contact' => 'Prof. Shalini Rao', 'designation' => 'Head of Department', 'city' => 'Mysuru', 'state' => 'Karnataka', 'pincode' => '570001', 'requirement' => 'Calculators for the examination hall and answer booklets for the internal tests.', 'qty' => 90, 'budget' => '30000', 'status' => 'accepted', 'message' => 'Calculators and answer booklets are in stock. Free delivery to the campus is included.', 'days' => 11, 'needed' => 12, 'items' => [['GS-EL-0002', null, 50, '499.00'], ['GS-OF-0019', null, 20, '590.00']]],
        ['kind' => 'bulk_order', 'customer' => 'Sakshi Arora', 'institution' => 'Pratham Reading Room (Demo)', 'type' => 'Library', 'contact' => 'Sakshi Arora', 'designation' => 'Volunteer', 'city' => 'New Delhi', 'state' => 'Delhi', 'pincode' => '110027', 'requirement' => 'Story books in Hindi and English for a community library for children between 6 and 14 years.', 'qty' => 80, 'budget' => '15000', 'status' => 'fulfilled', 'message' => 'We have added a small library discount on every title.', 'days' => 28, 'needed' => -8, 'items' => [['GS-BK-0109', null, 20, '219.00'], ['GS-BK-0106', null, 30, '105.00'], ['GS-BK-0105', null, 30, '169.00']]],
        ['kind' => 'partnership', 'customer' => null, 'institution' => 'Udaan Education Trust (Demo)', 'type' => 'NGO', 'contact' => 'Mary Fernandes', 'designation' => 'Programme coordinator', 'city' => 'Panaji', 'state' => 'Goa', 'pincode' => '403001', 'requirement' => 'We support 500 school children every year and would like to discuss a yearly school kit programme with donors.', 'qty' => 500, 'budget' => null, 'status' => 'reviewing', 'note' => 'Call planned with the coordinator.', 'days' => 8, 'needed' => null, 'items' => []],
        ['kind' => 'bulk_order', 'customer' => null, 'institution' => 'Bluebell Play School (Demo)', 'type' => 'School', 'contact' => 'Geeta Rawal', 'designation' => 'Owner', 'city' => 'Rajkot', 'state' => 'Gujarat', 'pincode' => '360001', 'requirement' => 'Montessori toys for two classrooms.', 'qty' => 12, 'budget' => '5000', 'status' => 'rejected', 'message' => 'We can offer the set below. The budget covers one classroom only.', 'days' => 21, 'needed' => 5, 'items' => [['GS-SK-0024', null, 6, '799.00'], ['GS-SK-0025', null, 6, '325.00']]],
        ['kind' => 'lab_stem_kits', 'customer' => null, 'institution' => 'Government Polytechnic Lab (Demo)', 'type' => 'College', 'contact' => 'T. Selvam', 'designation' => 'Lab assistant', 'city' => 'Salem', 'state' => 'Tamil Nadu', 'pincode' => '636007', 'requirement' => 'Breadboard kits and sensor packs for the electronics lab. Quotation needed on letterhead.', 'qty' => 40, 'budget' => '28000', 'status' => 'closed', 'message' => 'Quotation as requested. Valid for 15 days.', 'note' => 'No answer after two reminders.', 'days' => 47, 'needed' => -20, 'items' => [['GS-SK-0013', null, 30, '549.00'], ['GS-SK-0012', null, 10, '849.00']]],
    ],

    // term => how often it was searched; the number of results is measured after the search index is built
    'searches' => [
        'ssc cgl' => 184, 'lucent gk' => 162, 'ncert class 12 physics' => 141, 'upsc' => 133, 'scientific calculator' => 118, 'indian polity' => 109,
        'neet biology' => 96, 'quantitative aptitude' => 91, 'geometry box' => 77, 'school bag' => 74, 'hc verma' => 71, 'banking books' => 58,
        'railway ntpc' => 55, 'robotics kit' => 49, 'drawing book' => 46, 'class 10 sample paper' => 44, 'notebook' => 41, 'study lamp' => 37,
        'water bottle' => 34, 'word power made easy' => 33, 'python' => 29, 'ctet' => 27, 'highlighter' => 24, 'cat preparation' => 19,
        'premchand' => 16, 'microscope' => 15, 'laxmikant' => 14, 'gift for kids' => 5, 'odia medium books' => 9, 'gate civil engineering' => 13, 'ielts' => 11,
        'sanskrit' => 6, 'clat books' => 12, 'cricket bat' => 3, 'whiteboard' => 12, 'a4 paper' => 21,
    ],

    'subscribers' => [
        'aditi.rao', 'amit.kapoor', 'arpita.sen', 'bharat.naidu', 'charu.bhatt', 'dinesh.lal', 'esha.pandit', 'farhan.ali', 'gita.menon', 'harish.rana',
        'indu.sharma', 'jatin.mehra', 'kiran.bedekar', 'leela.das', 'madhav.joshi', 'naina.sethi', 'omkar.patil', 'pallavi.nayak', 'qasim.raza', 'reena.thakur',
        'sameer.dutta', 'trisha.paul', 'uday.shetty', 'vani.krishnan', 'wasim.akhtar', 'yamini.goel',
    ],
];
