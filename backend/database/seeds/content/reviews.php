<?php

declare(strict_types=1);

// A review is made of one or two points about its kind of product and, sometimes, a general remark.
return [
    // group => [category slugs, good points, small complaints]
    'groups' => [
        'exam' => [
            ['competitive-exam-books', 'government-exam-books'],
            ['Topics follow the exam pattern, so I did not have to search for what is important.', 'Solved papers at the end are the best part, I do two every Sunday.', 'Explanations are short and clear, even for the lengthy questions.', 'Started from zero and the first chapters were easy to follow.', 'Bahut acchi book hai, bhasha simple hai aur examples kaafi hain.', 'Good for revision, I marked the important pages and go through them every week.', 'My coaching teacher suggested this title and the edition is the latest one.', 'Practice questions go from easy to difficult, which keeps you going.', 'Covers almost everything I need for the first stage of the exam.', 'I compared it with my friend’s old edition and the new questions are really added.', 'Tables and one-line facts are handy for the last week.', 'Bought it for my brother, he has already finished four chapters.'],
            ['Paper is a little thin, so I use a pencil instead of a pen.', 'The binding could be stronger for such a thick book.', 'A few answers in the key had printing mistakes.', 'Current affairs part gets old quickly, you need a monthly magazine with it.', 'I would have liked more questions for the second stage.'],
        ],
        'school' => [
            ['school-books'],
            ['Original print, same as the copies from the school shop.', 'All chapters and exercises match the school syllabus.', 'Pages are clean and the diagrams are printed sharply.', 'My daughter’s teacher checked it and said it is the right edition.', 'We could not find this one in our town, so ordering here saved a trip.', 'Print quality is good and the pages do not show through.', 'Exercises after every chapter are enough for class tests.', 'Got the full set before the school reopened.', 'Colour pages keep my son interested.', 'Useful for board preparation along with the sample papers.'],
            ['One corner was slightly bent when it came.', 'The cover is soft, so we had to put a plastic cover on it.', 'Delivery took one day longer than the date shown.'],
        ],
        'college' => [
            ['college-university-books', 'engineering-medical-management'],
            ['Explains the theory step by step, helpful when you miss a lecture.', 'Solved examples are close to what we get in the university paper.', 'It is the standard book for our semester and the price here was lower than near campus.', 'Heavy book, but you will use it for more than one subject.', 'Diagrams are clear and labelled well.', 'I use it with the class notes and it fills all the gaps.', 'Problems at the end of the chapters are challenging in a good way.', 'Helped me clear a backlog paper.', 'Numericals are arranged topic-wise, good for the entrance as well.', 'Bought the set with two friends from the hostel, all copies were fine.'],
            ['Too detailed if you only want to pass the paper.', 'Font size is small in some sections.', 'Some topics need another reference book.'],
        ],
        'reading' => [
            ['reference-subject-books', 'story-books-general-knowledge'],
            ['Language is easy, so even my younger one could follow.', 'A book you can open at any page and learn something.', 'Good gift for a birthday, neat cover and nice paper.', 'I had read it in school and bought a copy for my children now.', 'Small enough to carry in the bag and read on the train.'],
            ['Print is a bit small for older readers.', 'The cover got a small scratch in transit.'],
        ],
        'ebook' => [
            ['pdf-ebooks', 'competitive-exam-ebooks', 'academic-study-materials', 'digital-notes-guides'],
            ['Downloaded within a minute after the payment.', 'Opens well on my phone and the text is searchable.', 'I printed only the pages I needed for revision.', 'The sample showed exactly what the full file looks like.', 'Notes are to the point, no filler.', 'Easy to read during my bus journey to college.', 'Payment by UPI was quick and the file was in my library at once.', 'Headings and tables make revision fast.', 'Good value compared with the printed guide.', 'I moved to a new phone and could download it again without any problem.'],
            ['Better on a tablet, the tables look small on a phone.', 'Please add a dark mode version.', 'A few more solved examples would make it complete.'],
        ],
        'papers' => [
            ['practice-papers', 'premium-study-resources'],
            ['Level is close to the actual paper, not too easy.', 'Answer key has short explanations, so I learn from my mistakes.', 'I solve one paper every Saturday with a timer.', 'Printing at the cyber cafe was simple because the pages are A4.', 'My score went up after the fifth paper, mostly because of better timing.', 'Section-wise marking helped me find my weak topics.', 'Good mix of old and new type of questions.', 'Used these papers in our study group, everyone liked the level.'],
            ['Two questions in one paper were repeated.', 'I wish there was space for rough work on the page.', 'Explanations for the maths part could be longer.'],
        ],
        'course' => [
            ['recorded-courses'],
            ['Teacher goes slowly and repeats the important steps.', 'I can study after work, that is the biggest advantage for me.', 'Practice sheets after each topic are very useful.', 'Topics are arranged in a proper order from basic to advanced.', 'Hindi and English mix is easy to understand.', 'Finished the first part in two weeks with one hour a day.', 'Much cheaper than joining a coaching class.'],
            ['I would like more doubt-solving examples.', 'Some topics feel a bit long, but they are easy to skip.'],
        ],
        'writing' => [
            ['pens-pencils-markers', 'sticky-notes-highlighters', 'erasers-sharpeners', 'sketch-pens-colour-pencils'],
            ['Costs less than at our local stationery shop.', 'Bought it for school, now I use it in the office as well.'],
            ['The outer box is a bit thin.'],
        ],
        'paper' => [
            ['notebooks-registers', 'practical-files', 'folders-paper', 'drawing-books', 'craft-paper', 'files-folders', 'printer-paper-cartridges', 'printing-supplies'],
            ['Ordered ten for the family, good price for this quality.', 'We use it in our tuition centre and reorder every month.'],
            ['The colour was a bit different from the picture.'],
        ],
        'art' => [
            ['watercolours-paints', 'brushes-canvas', 'diy-art-kits', 'school-project-materials'],
            ['My daughter spent the whole Sunday with it.'],
            ['The box had a small dent, everything inside was fine.'],
        ],
        'gear' => [
            ['school-bags-backpacks', 'pencil-pouches', 'lunch-boxes', 'water-bottles', 'study-lamps', 'desk-organizers', 'school-accessories', 'geometry-boxes'],
            ['Using it every day for a month and it still looks new.', 'Size is just right for daily school use.', 'Light to carry and easy to clean.', 'My son’s friends asked where we bought it.', 'Good finish for this price, no sharp edges.'],
            ['The colour is a shade darker than on the screen.'],
        ],
        'tech' => [
            ['scientific-calculators', 'digital-writing-pads', 'educational-tablets', 'headphones', 'usb-drives', 'computer-accessories', 'electronic-learning-devices'],
            ['Works as described, set up in five minutes.'],
            ['The leaflet is printed in very small letters.'],
        ],
        'stem' => [
            ['robotics-kits', 'science-experiment-kits', 'coding-kits', 'electronics-learning-kits', 'mathematics-learning-tools', 'puzzle-brain-games', 'montessori-learning-kits'],
            ['Keeps children away from the phone for hours.'],
            ['Younger children will need help with the first steps.'],
        ],
        'office' => [
            ['office-stationery', 'school-college-bulk-kits', 'classroom-supplies', 'library-supplies'],
            ['Good quality for daily use in our office.', 'Ordered for our coaching centre, all pieces were in order.', 'Reasonable price for the quantity.', 'Heavy parcel, but it came well packed.', 'Our school library uses these now, neat and uniform.', 'GST invoice was correct, which matters to us.'],
            ['Delivery person could not bring it to the second floor.', 'One piece had a small dent, still usable.'],
        ],
    ],

    // Points that only make sense for one kind of product: category => list
    'specific' => [
        'reference-subject-books' => ['Meanings and examples are given together, which helps to remember.', 'I keep it on the study table and open it almost every day.', 'Exercises are short, so I can do two pages daily.', 'My marks in the grammar section have improved.'],
        'story-books-general-knowledge' => ['Finished it in two days, could not put it down.', 'We read a few pages every night, it has become a habit.', 'Simple language, but the stories stay with you.', 'My mother is reading it now after me.'],
        'notebooks-registers' => ['Paper is smooth and the ink does not spread.', 'Binding is strong, no loose pages after two months.', 'Lines are light and evenly printed.', 'Exactly the size that the school asked for.'],
        'pens-pencils-markers' => ['Writes smoothly and does not smudge.', 'Good grip, no pain even after a three-hour paper.', 'My kids finished half of the pack in a month, they use it that much.', 'Ordered again before my exams.'],
        'erasers-sharpeners' => ['Clean and no paper tearing.', 'Points come out sharp without breaking the lead.', 'The shavings stay inside, no mess on the table.'],
        'geometry-boxes' => ['Compass stays firm while drawing, that is what I wanted.', 'Markings on the scale are clear and do not rub off.', 'The box closes tightly, nothing falls out in the bag.', 'Better than the one we got from the school shop.'],
        'practical-files' => ['My teacher accepted the file without any comment, right format.', 'Pages are thick enough for diagrams.', 'Cover is hard and survives the school bag.'],
        'folders-paper' => ['Holds all my papers without folding them.', 'I use it for tests and assignments.', 'Good thickness, no tearing at the edges.'],
        'sticky-notes-highlighters' => ['Colours are bright but do not show on the other side.', 'I use one colour for each subject, revision is much faster now.', 'Sticks well and comes off without marks.'],
        'drawing-books' => ['Paper takes pencil shading very well.', 'Pages lie flat, which is important for drawing.', 'My son fills one of these every month.'],
        'sketch-pens-colour-pencils' => ['Shades are rich and blend nicely.', 'Leads do not break when sharpening.', 'Caps close tightly, so they last long.', 'Nothing was dried out, all colours work.'],
        'watercolours-paints' => ['Colours mix well and look fresh after drying.', 'Washes off hands easily.', 'A little paint goes a long way.'],
        'brushes-canvas' => ['Hairs and edges are neat, good quality for a beginner.', 'Painted my first landscape with this.', 'Surface takes acrylic well.'],
        'craft-paper' => ['Folds neatly without cracking.', 'Bright colours on both sides of the sheet, great for decorations.', 'We made a whole garland for the class with it.'],
        'diy-art-kits' => ['Instructions have pictures, so my daughter could do it alone.', 'Made a wall piece for our living room with it.', 'A nice birthday gift, everything is in the box.'],
        'school-project-materials' => ['Saved us on a Sunday evening before the project submission.', 'Got compliments for the project in class.', 'Good enough for a full class activity.'],
        'school-bags-backpacks' => ['Straps are soft and the weight sits well on the back.', 'Strong zip and neat stitching.', 'All books and a tiffin box fit easily.', 'Took it on a two-day trip as well.'],
        'pencil-pouches' => ['Holds more than it seems.', 'They allowed it in the exam centre.', 'Zip runs smoothly.'],
        'lunch-boxes' => ['No leakage, even with dal.', 'Easy for a small child to open.', 'Food does not mix and it is easy to clean.'],
        'water-bottles' => ['No leakage even when it lies flat in the bag.', 'Easy to clean because the mouth is wide.', 'Survived a few falls already.'],
        'study-lamps' => ['Light is soft on the eyes, I read for hours.', 'The arm stays where I put it.', 'Helps a lot during power cuts and late-night study.'],
        'desk-organizers' => ['Keeps my table tidy, everything has its place now.', 'Sturdy, does not tip over.', 'Fits pens, scale, scissors and even my calculator.'],
        'school-accessories' => ['Simple thing, but we use it daily.', 'Looks neat and does its job.', 'Bought one for each child.'],
        'scientific-calculators' => ['Buttons are easy to press and the display is clear.', 'Allowed in our semester exam, checked with the department.', 'Genuine product, packing was sealed.', 'Does everything I need in the first year.'],
        'digital-writing-pads' => ['Saves a lot of paper in our house.', 'My son practises tables on it every evening.', 'Pen feels natural and lines are thin.'],
        'educational-tablets' => ['Good for reading PDFs and watching lessons.', 'Battery lasts a full day of classes.', 'Screen is bright and big enough for notes.'],
        'headphones' => ['Voice is clear in online classes, the teacher can hear me well.', 'Comfortable even after two hours.', 'Sound is good for this price.'],
        'usb-drives' => ['Copies large files quickly.', 'Small and strong, it hangs on my key ring.', 'Full capacity is there, I checked.'],
        'computer-accessories' => ['Connected to my laptop without any extra software.', 'Works on both my laptop and the college computer.', 'Made my long typing work easier.'],
        'electronic-learning-devices' => ['My daughter asks for it as soon as she is back from school.', 'Sound is not too loud, thank you for that.', 'Learns while playing, we are happy with it.'],
        'robotics-kits' => ['We built the first model together in one evening.', 'My daughter showed it in the school exhibition and won a prize.', 'Parts fit well and the manual has clear pictures.', 'Good first step into robotics.'],
        'science-experiment-kits' => ['We try something new with it every weekend.', 'He explained it to his grandparents, that was worth the price.', 'Better than any science video.', 'Used it for the holiday homework as well.'],
        'coding-kits' => ['Code examples worked at the first try.', 'Made a small temperature display for my college project.', 'Good kit to start with microcontrollers.'],
        'electronics-learning-kits' => ['Good way to understand circuits, better than only reading.', 'All parts were there, packed in labelled packets.', 'We use it in our school lab with groups of four.'],
        'mathematics-learning-tools' => ['My son finally understood what the teacher meant.', 'Edges are smooth and the colours are cheerful.', 'I use it in my tuition class for the small ones.'],
        'puzzle-brain-games' => ['The whole family plays with it now.', 'Keeps children away from the phone for hours.', 'Good quality, moves smoothly.'],
        'montessori-learning-kits' => ['Wood is smooth and the colours do not come off.', 'My three-year-old plays with it every single day.', 'Safe edges and just the right size for small hands.'],
        'office-stationery' => ['Strong and works without jamming.', 'Looks good on the desk too.'],
        'files-folders' => ['Holds a full year of papers.', 'Metal parts are strong and close properly.', 'Label on the side makes files easy to find.'],
        'printer-paper-cartridges' => ['No paper jam till now, even with double-sided printing.', 'Prints come out dark and clean.'],
        'printing-supplies' => ['Went through our machine without any trouble.', 'Finish is clear, no bubbles.'],
        'school-college-bulk-kits' => ['Saved us a lot of time during admissions.', 'Quality is the same in the whole lot.'],
        'classroom-supplies' => ['We use it in our tuition centre every day.', 'Easy to clean, no marks left.'],
        'library-supplies' => ['Our school library looks organised now.', 'Easy to fix and strong enough.'],
    ],
    'general' => ['Delivered in four days.', 'Packing was good.', 'Will order again.', 'Value for money.', 'Fast delivery to our small town, thank you.', 'Got it with a coupon, so even cheaper.', 'Exactly as shown in the picture.', 'Recommended.', 'Tracking details came on time.', 'This was my first order here and it went smoothly.', 'Happy with the purchase.', 'Second time I am buying this.'],

    'general_digital' => ['Value for money.', 'Recommended.', 'Will buy the next one too.', 'Exactly as described.', 'Happy with the purchase.', 'Got it with a coupon, so even cheaper.', 'No waiting for the courier.'],
    'general_complaints' => ['Delivery took one day longer than the date shown.', 'The outer box was a little pressed, but the product was fine.', 'It was cheaper last month.', 'Please keep more of these in stock, I had to wait.'],

    'titles' => [
        5 => ['Very useful', 'Excellent', 'Just what I needed', 'Worth every rupee', 'Highly recommended', 'Great quality', 'Loved it', 'Best buy this month', 'Perfect', 'Superb', 'Very happy', 'Paisa vasool'],
        4 => ['Good product', 'Good, with small issues', 'Nice quality', 'Does the job well', 'Happy with it', 'Good value', 'Almost perfect'],
        3 => ['Okay for the price', 'Average', 'Decent, could be better', 'Mixed feelings'],
        2 => ['Expected better', 'Not satisfied'],
        1 => ['Disappointed'],
    ],

    // Reviews with 1 or 2 stars: [text, answer of the store]
    'critical' => [
        'book' => [
            ['Received it with a torn wrapper and one corner damaged. Support arranged a return, but I lost a week.', 'We are sorry about the damaged parcel. We now pack this title in a stronger box.'],
            ['The content is fine, but the print is poor on some pages.', 'Thank you for the feedback. We have passed it on to the publisher. You can request a return for a misprinted copy.'],
            ['Good book, but the paper is thin and the pen shows through on the other side.', 'Thank you for the honest feedback. The paper is the choice of the publisher; a pencil or a gel pen with a fine tip works better on it.'],
            ['I found a few mistakes in the answers at the back. It confused me more than it helped.', 'We are sorry about that. Please send us the page numbers at support@gimt.store and we will pass them on to the publisher.'],
            ['The explanations are too short for a beginner. I had to look up most topics elsewhere.', 'Thank you for telling us. Reviews like yours help other students to choose the right level.'],
            ['The binding came loose in the second week.', 'That should not happen. Please write to support@gimt.store with your order number so that we can help.'],
            ['I already had an older edition and not much is new in this one.', 'Thank you for the feedback. We mention the edition and the year on the product page so that you can compare before you buy.'],
        ],
        'goods' => [
            ['Not what I expected from the pictures. It is smaller than I thought.', 'Thank you for telling us. The exact measurements are in the specifications, and you can request a return within 7 days of delivery.'],
            ['Came three days after the promised date, so I had already bought one in the market.', 'Sorry for the late delivery. The courier had a delay in your area; we should have informed you earlier.'],
            ['Stopped being useful after a few weeks. For this price I wanted something that lasts longer.', 'We are sorry to hear this. Please write to support@gimt.store with your order number so that we can help.'],
            ['The colour is quite different from the picture on the website.', 'We are sorry about that. Screens show colours differently, and we will check our picture. You can request a return within 7 days of delivery.'],
            ['Only average quality. I have seen better ones at the same price.', 'Thank you for the honest feedback. We have passed it on to our buying team.'],
        ],
        'digital' => [
            ['The file is fine, but I expected more pages for this price.', 'Thank you for the feedback. The number of pages and a free sample are on the product page, so that you can check before you buy.'],
            ['Useful material, but the pages are hard to read on a small phone.', 'Thank you for telling us. The file is made for A4 paper, so a tablet, a computer or a printout works better.'],
            ['I was looking for Hindi medium and bought this by mistake.', 'We are sorry for the confusion. The language is shown on the product page. Please write to support@gimt.store and we will look for a solution.'],
        ],
    ],

    // Shown on the homepage: sku => [rating, title, text]
    'featured' => [
        'GS-BK-0002' => [5, 'One book for the whole syllabus', 'I was using four different books for SSC CGL and always felt lost. This guide has all sections in one place with practice after every topic. My mock score has improved steadily in two months.'],
        'GS-BK-0006' => [5, 'Must have for UPSC', 'Original copy with good print, well packed and delivered in four days. The tables at the end of the chapters make revision so much easier.'],
        'GS-SK-0005' => [5, 'Weekends are fun again', 'My son and I do one experiment every Sunday. The instructions are clear and most things are already in the box. He has started writing his own observation book.'],
        'GS-EB-0036' => [5, 'Good practice before the boards', 'I got the papers right after the payment and printed two at a time. The level is similar to our pre-board exam and the answers explain the steps.'],
        'GS-SE-0001' => [4, 'Strong bag for college', 'Carrying a 15-inch laptop, two books and a bottle every day since a month. Zips are smooth and the straps are comfortable. A rain cover would make it perfect.'],
        'GS-ST-0019' => [5, 'Everything in one box', 'Ordered the kit for my daughter who is in Class 9. Notebooks, geometry box, pens, all of good quality. It saved me a long trip to the market before the session started.'],
    ],
];
