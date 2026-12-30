<?php

declare(strict_types=1);

// type => [slug, name, tagline, icon, tint, seo_title, seo_description, description]; subjects, boards and languages are filters without a page.
$class = static fn (int $n, string $tagline, string $tint, string $intro): array => [
    "class-$n", "Class $n", $tagline, 'school', $tint,
    "Class $n Books, Study Material & Stationery",
    "Class $n textbooks, workbooks, sample papers, e-books and stationery for CBSE, ICSE and state boards. Filter by subject and board.",
    $intro,
];

return [
    'exam' => [
        ['upsc', 'UPSC', 'Civil Services Prelims and Mains', 'trophy', '#F2E4FB', 'UPSC Books & E-books for Prelims and Mains', 'UPSC Civil Services books on polity, history, geography, economy and CSAT, with e-books, notes and combo packs for Prelims preparation.', 'Books and digital material for the Civil Services Examination, from first reading to Prelims revision.'],
        ['ssc', 'SSC', 'CGL, CHSL, MTS and GD', 'layers', '#EFF2FC', 'SSC Books for CGL, CHSL, MTS & GD', 'SSC exam guides, quantitative aptitude, reasoning, English and general awareness books with practice papers for CGL, CHSL, MTS and GD Constable.', 'Guides and practice for Staff Selection Commission exams, section by section.'],
        ['banking', 'Banking', 'IBPS, SBI, RBI and insurance', 'landmark', '#E9F5FC', 'Banking Exam Books: IBPS, SBI, RBI', 'Books and practice papers for IBPS PO, Clerk, SBI and insurance exams covering reasoning, quant, English and banking awareness.', 'Reasoning, quant, English and banking awareness for bank and insurance recruitment.'],
        ['railway', 'Railway', 'RRB NTPC and Group D', 'train-front', '#FDF2E4', 'Railway Exam Books: RRB NTPC & Group D', 'RRB NTPC and Group D guides, practice sets, general science and bilingual papers for railway recruitment exams.', 'Guides, practice sets and general science for Railway Recruitment Board exams.'],
        ['teaching', 'Teaching', 'CTET, TETs, KVS and NVS', 'graduation-cap', '#E5F4FA', 'Teaching Exam Books: CTET, TET, KVS, NVS', 'CTET Paper I and II, State TET, KVS, NVS, UGC NET and B.Ed. entrance books on pedagogy, child development and subjects.', 'Pedagogy, child development and subject preparation for teaching eligibility and recruitment.'],
        ['defence', 'Defence', 'NDA, CDS, AFCAT and Agniveer', 'shield', '#EEF2F5', 'Defence Exam Books: NDA, CDS, AFCAT', 'NDA, CDS, AFCAT and Agniveer exam books with mathematics, general ability and mock tests.', 'Written exam preparation for officer and soldier entries in the armed forces.'],
        ['state-exams', 'State Exams', 'State PSC, police and more', 'file-text', '#FAF3F1', 'State Exam Books: PSC, Police & More', 'Books for UPPSC, BPSC, MPSC, police constable and other state recruitment exams in English and Hindi.', 'State PSC, police and other recruitment exams, with state-specific general knowledge.'],
        ['engineering', 'Engineering', 'JEE Main and entrance tests', 'wrench', '#EFF2FC', 'Engineering Entrance Books: JEE Main', 'JEE Main and engineering entrance books for physics, chemistry and mathematics with solved papers and problem sets.', 'Physics, chemistry and maths for engineering entrance exams.'],
        ['medical', 'Medical', 'NEET UG preparation', 'stethoscope', '#FCE6EE', 'NEET UG Books & Mock Tests', 'NEET UG biology, physics and chemistry books, diagram notes, mock tests and practice papers for medical entrance.', 'Biology, physics and chemistry preparation for the medical entrance exam.'],
        ['management', 'Management', 'CAT, CMAT and MBA entrance', 'briefcase', '#F7EEFC', 'CAT, CMAT & MBA Entrance Books', 'CAT quantitative aptitude, data interpretation, logical reasoning and verbal ability books, with guides for CMAT and MAH-MBA CET.', 'Quant, reasoning and verbal ability for MBA entrance tests.'],
        ['other-exams', 'Other Exams', 'CUET, UGC NET, LIC and more', 'settings', '#E9F5FC', 'Books for Other Competitive Exams', 'Books for CUET, UGC NET, Navodaya entrance, LIC, EPFO and other competitive exams that do not fit a single category.', 'Entrance and recruitment exams outside the big groups, such as CUET, UGC NET and insurance.'],
    ],
    'class' => [
        ['nursery-kg', 'Nursery & KG', 'Letters, numbers and play', 'star', '#FDF2E4', 'Nursery & KG Books, Toys and Learning Kits', 'Tracing books, number books, phonics pads, Montessori toys and first art supplies for Nursery, LKG and UKG children.', 'First books and hands-on toys for pre-primary children.'],
        $class(1, 'First words and sums', '#E5F4FA', 'Early reading, handwriting and number work for the first year of primary school.'),
        $class(2, 'Reading gets fluent', '#F2E4FB', 'Simple stories, addition and subtraction, and neat handwriting practice.'),
        $class(3, 'Tables and stories', '#FAF3F1', 'Multiplication, grammar basics and the world around us.'),
        $class(4, 'Curious and confident', '#EFF2FC', 'Stronger reading, fractions and first science ideas.'),
        $class(5, 'Ready for middle school', '#FDF2E4', 'Decimals, longer writing and general knowledge before middle school.'),
        $class(6, 'New subjects begin', '#E9F5FC', 'Separate science and social science books, geometry and entrance practice for Navodaya.'),
        $class(7, 'Building the basics', '#F7EEFC', 'Algebra, experiments and grammar that support the higher classes.'),
        $class(8, 'Foundation year', '#E5F4FA', 'Foundation topics in maths and science, with worksheets and projects.'),
        $class(9, 'Board syllabus starts', '#EEF2F5', 'The two-year board journey starts here: textbooks, question banks and lab files.'),
        $class(10, 'Board exam year', '#FCE6EE', 'Textbooks, question banks, sample papers and exam day supplies for the board year.'),
        $class(11, 'Choose your stream', '#EFF2FC', 'Science, commerce and humanities books, with a first look at entrance exams.'),
        $class(12, 'Boards and entrances', '#F2E4FB', 'Board textbooks, reference books and entrance preparation in one place.'),
    ],
    'course' => [
        ['btech', 'B.Tech', 'Maths, computing and core subjects', 'cpu', '#EFF2FC', 'B.Tech Books, Notes & Drawing Instruments', 'Engineering mathematics, programming, DBMS, operating systems and electrical textbooks, with calculators and drawing sets for B.Tech students.', 'Textbooks, notes and tools for engineering degree students.'],
        ['mbbs', 'MBBS', 'Anatomy, physiology, biochemistry', 'stethoscope', '#FCE6EE', 'MBBS Books: Anatomy, Physiology, Biochemistry', 'First-year MBBS textbooks and revision notes in anatomy, physiology and biochemistry.', 'Pre-clinical textbooks and notes for medical students.'],
        ['bsc', 'B.Sc', 'Physics, chemistry, maths', 'flask-conical', '#E5F4FA', 'B.Sc Books: Physics, Chemistry & Maths', 'Textbooks in physics, physical chemistry and real analysis for B.Sc students, with lab records and calculators.', 'Science degree textbooks and lab supplies.'],
        ['bcom', 'B.Com', 'Accounts, tax and statistics', 'chart-no-axes-column', '#FDF2E4', 'B.Com Books: Accounts, Tax & Statistics', 'Advanced accounts, income tax and business statistics books and notes for B.Com and BBA students.', 'Accounts, taxation and statistics for commerce degrees.'],
        ['ba', 'BA', 'History, politics and literature', 'book-text', '#FAF3F1', 'BA Books: History, Political Science & English', 'Political theory, Indian history and literature books for BA students and civil services aspirants.', 'Humanities textbooks that also support civil services preparation.'],
        ['bca', 'BCA', 'Programming and databases', 'laptop', '#F2E4FB', 'BCA Books: C, Python, DBMS & OS', 'Programming in C and Python, database and operating system books and notes for BCA students.', 'Programming, databases and systems for computer application students.'],
        ['mba', 'MBA', 'Marketing, finance and HR', 'briefcase', '#F7EEFC', 'MBA Books: Marketing, Finance & HR', 'Marketing management, financial management and organisational behaviour textbooks with short framework notes for MBA students.', 'Core management textbooks and case-ready notes.'],
        ['ca', 'CA', 'Foundation and beyond', 'scale', '#E9F5FC', 'CA Foundation Books & Notes', 'Accounting, business laws and taxation books and notes for CA Foundation students.', 'Accounting, law and tax material for CA students.'],
        ['diploma-iti', 'Diploma & ITI', 'Trades and technical drawing', 'wrench', '#EEF2F5', 'Diploma & ITI Books, Tools and Kits', 'Electrician trade theory, electrical technology, drawing instruments and electronics kits for polytechnic and ITI students.', 'Trade theory, drawing tools and practice kits for technical courses.'],
    ],
    'subject' => [
        ['mathematics', 'Mathematics'], ['science', 'Science'], ['physics', 'Physics'], ['chemistry', 'Chemistry'], ['biology', 'Biology'],
        ['english', 'English'], ['hindi', 'Hindi'], ['social-science', 'Social Science'], ['environmental-studies', 'Environmental Studies'],
        ['computer-science', 'Computer Science'], ['accountancy', 'Accountancy'], ['business-studies', 'Business Studies'], ['economics', 'Economics'],
        ['general-knowledge', 'General Knowledge'], ['reasoning', 'Reasoning'], ['quantitative-aptitude', 'Quantitative Aptitude'],
        ['history', 'History'], ['geography', 'Geography'], ['polity', 'Polity'],
    ],
    'board' => [['cbse', 'CBSE'], ['icse', 'ICSE'], ['state-board', 'State Board']],
    'language' => [['english', 'English'], ['hindi', 'Hindi'], ['bilingual', 'Bilingual']],
];
