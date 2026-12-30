/** Writes a sample catalogue that covers every kind and cover style: node sample-products.mjs > samples.json */
const P = [];
const add = (kind, c1, c2, extra = {}) => P.push({ sku: `${String(P.length + 1).padStart(3, '0')}-${kind}${extra.style ? `-s${extra.style}` : ''}`, name: extra.name ?? kind, art: { kind, c1, c2, ...extra } });

add('book', '#0f3d91', '#ffc42e', { style: 1, title: ['General', 'Knowledge', '2026'], sub: 'Objective', author: 'Editorial Team', badge: '2026', motif: 'globe' });
add('book', '#12408f', '#f5a623', { style: 2, title: ['Quantitative Aptitude'], sub: 'For Competitive Exams', author: 'R. K. Sharma', motif: 'calculator' });
add('book', '#17357f', '#f08a24', { style: 3, title: ['UPSC', 'Civil Services', 'Prelims'], sub: 'Complete Study Material', badge: '2026', motif: 'parliament' });
add('book', '#7c3aed', '#f59e0b', { style: 4, title: ['Mathematics', 'Class 10'], sub: 'Textbook with solved examples', author: 'Dr. Meera Nair', badge: 'CBSE', motif: 'chart' });
add('book', '#a3231f', '#ffb547', { style: 5, title: ['Physics', 'Class 12'], sub: 'Concepts and numericals', author: 'A. Verma & S. Iyer', badge: 'New', motif: 'atom' });
add('book', '#b3122a', '#ffc93c', { style: 6, title: ['SSC CGL', 'Complete Guide', '2026'], sub: 'Tier I and Tier II', author: 'Exam Desk', badge: '2026', motif: 'shield' });
add('book', '#0f766e', '#e2a03f', { style: 7, title: ['Principles of', 'Engineering Mechanics'], sub: 'Third edition', author: 'P. N. Banerjee', motif: 'gear' });
add('book', '#1e1b4b', '#facc15', { style: 8, title: ['Learn', 'Python', 'Fast'], sub: 'Projects for beginners', author: 'Kavya Rao', badge: '2026', motif: 'code' });
add('book', '#0b7a4b', '#ffe08a', { style: 1, title: ['Environmental Studies and', 'Sustainable Development for', 'Undergraduate Students'], sub: 'As per the latest syllabus of all universities', author: 'Dr. Lakshmi Narayanan Subramaniam', badge: '2026', motif: 'leaf' });
add('book', '#d9480f', '#ffe066', { style: 2, title: ['ABC'], sub: 'My first picture book', motif: 'abc' });
add('book', '#f4b400', '#7c2d12', { style: 3, title: ['The Banyan Tree', 'and Other Stories'], author: 'Anita Deshpande', motif: 'tree' });
add('book', '#0e7490', '#f43f5e', { style: 4, title: ['Human Anatomy and Physiology', 'Volume 1'], sub: 'For MBBS and allied health courses', author: 'Dr. R. Kulkarni', motif: 'heart-pulse' });
add('book', '#1d4ed8', '#fde047', { style: 5, title: ['RRB NTPC', '30 Practice Sets'], sub: 'CBT 1 and CBT 2', badge: '2026', author: 'Rail Exam Cell', motif: 'train' });
add('book', '#4c1d95', '#f9a8d4', { style: 6, title: ['Banking', 'Awareness'], sub: 'IBPS PO, Clerk and SBI', badge: '2026', motif: 'bank' });
add('book', '#7f1d1d', '#c9a227', { style: 7, title: ['Organic Chemistry: Reactions, Mechanisms and Problems'], sub: 'JEE Main and Advanced', author: 'M. S. Chauhan', badge: 'JEE', motif: 'flask' });
add('book', '#dc2626', '#fef3c7', { style: 8, title: ['NEET', 'Biology', 'Question Bank'], sub: '5000+ questions', badge: '2026', motif: 'leaf' });
add('book', '#92400e', '#fbbf24', { style: 3, title: ['प्राचीन भारत', 'का इतिहास'], sub: 'Ancient Indian history in Hindi', author: 'संपादकीय टीम', motif: 'pillars' });
add('book', '#312e81', '#38bdf8', { style: 5, title: ['Rocket Science', 'for Kids'], sub: 'Ages 8 to 12', motif: 'rocket' });
add('book', '#9d174d', '#fcd34d', { style: 2, title: ['Learn', 'Music Theory'], author: 'S. Ranade', motif: 'music' });
add('book', '#334155', '#fb923c', { style: 1, title: ['English', 'Grammar'], sub: 'Rules and practice', author: 'J. Fernandes', motif: 'pen' });
add('book', '#065f46', '#fcd34d', { style: 6, title: ['Business Studies'], motif: 'none' });
add('ebook', '#4c1d95', '#ffd23f', { style: 3, title: ['Indian Polity', 'Notes'], sub: 'Quick revision', badge: 'PDF', motif: 'parliament' });
add('ebook', '#0369a1', '#fbbf24', { style: 1, title: ['Previous Year', 'Papers 2026'], sub: 'JEE Main', motif: 'pen', author: 'GIMT Digital' });
add('ebook', '#be123c', '#fde68a', { style: 7, title: ['Data Structures', 'Handbook'], sub: 'With C++ programs', motif: 'code' });
add('course', '#1e3a8a', '#ffb020', { title: ['Python', 'for Beginners'], sub: '40 recorded lessons', author: 'Kavya Rao', badge: 'HD', motif: 'code' });
add('course', '#7c2d92', '#ffd23f', { title: ['UPSC Prelims Foundation Course'], sub: 'History, polity and economy', motif: 'pillars' });
add('combo-books', '#1c7c3c', '#1d4ed8', { titles: ['Reasoning', 'Quant', 'English'] });
add('combo-books', '#1e3a8a', '#b91c1c', { titles: ['UPSC Civil Services', 'Railway'], label: 'Exam Combo' });

add('notebook', '#5b14d6', '#ffc42e'); add('notebook', '#0ea5e9', '#f97316', { count: 4, label: 'Long Notebook' }); add('spiral-notebook', '#0ea5a4', '#ffd166', { label: 'Spiral Notebook' }); add('register', '#1e3a8a', '#7f1d1d', { label: 'Register' });
add('pen', '#1d4ed8', '#e11d48', { count: 3 }); add('pen-set', '#1e293b', '#f59e0b', { count: 5 }); add('pencil-set', '#e11d48', '#1f2937', { count: 10 }); add('marker-set', '#1f2937', '#2563eb', { count: 4, label: 'WHITEBOARD' });
add('eraser', '#2563eb', '#f43f5e', { label: 'SOFT', count: 3 }); add('sharpener', '#f97316', '#2563eb'); add('geometry-box', '#2563eb', '#facc15', { label: 'Geometry Box' }); add('practical-file', '#15803d', '#facc15', { label: 'Practical File' });
add('folder', '#f59e0b', '#2563eb', { count: 3 }); add('paper-ream', '#1d4ed8', '#38bdf8', { label: 'A4 75 GSM' }); add('loose-sheets', '#7c3aed', '#fbbf24', { label: 'Ruled Sheets' }); add('sticky-notes', '#ffe45c', '#7cd4ff', { label: 'Revise!' }); add('highlighter-set', '#ffec3d', '#7dff8a', { count: 5 });

add('sketchbook', '#1f2937', '#f97316', { label: 'Sketchbook' }); add('sketch-pens', '#e11d48', '#2563eb', { count: 12 }); add('colour-pencils', '#f97316', '#1d4ed8', { count: 24 }); add('watercolour', '#1f2937', '#f43f5e', { count: 12 });
add('poster-paint', '#e11d48', '#facc15', { count: 6 }); add('acrylic-tubes', '#2563eb', '#f59e0b', { count: 6 }); add('brush-set', '#b91c1c', '#1f2937', { count: 6 }); add('canvas', '#38bdf8', '#f97316'); add('craft-paper', '#f43f5e', '#facc15', { label: 'Craft Paper' });
add('art-kit', '#7c3aed', '#f59e0b', { label: 'Art Kit' }); add('chart-paper', '#38bdf8', '#facc15'); add('glue', '#1d4ed8', '#f97316', { label: 'GLUE' }); add('scissors', '#f97316', '#1f2937');

add('backpack', '#1e40af', '#facc15'); add('pouch', '#db2777', '#fde68a'); add('lunch-box', '#0ea5e9', '#f97316', { label: 'Tiffin' }); add('bottle', '#38bdf8', '#1e3a8a', { label: 'HYDRATE' }); add('study-lamp', '#f8fafc', '#5b14d6'); add('desk-organizer', '#475569', '#f59e0b');
add('id-card', '#1d4ed8', '#f59e0b'); add('umbrella', '#1e3a8a', '#f43f5e'); add('exam-pad', '#7c3aed', '#facc15', { label: 'Exam Pad' });

add('calculator', '#1f2937', '#f59e0b', { label: 'fx-240' }); add('writing-pad', '#22c55e', '#f43f5e', { label: '8.5"' }); add('tablet', '#1f2937', '#7c3aed'); add('headphones', '#1e3a8a', '#94a3b8'); add('earphones', '#1f2937', '#e11d48'); add('usb-drive', '#e11d48', '#1f2937', { label: '64 GB' });
add('mouse', '#1f2937', '#38bdf8'); add('keyboard', '#1f2937', '#38bdf8'); add('webcam', '#1f2937', '#38bdf8'); add('power-bank', '#1f2937', '#22c55e', { label: '10000 mAh' }); add('learning-laptop', '#f97316', '#2563eb'); add('globe', '#1d4ed8', '#b45309');

add('robot-car', '#facc15', '#1f2937'); add('robot-arm', '#f97316', '#1f2937'); add('robot-toy', '#38bdf8', '#f97316'); add('science-kit', '#7c3aed', '#22c55e', { label: 'Science Lab' }); add('microscope', '#1e3a8a', '#e2e8f0'); add('telescope', '#1e293b', '#f59e0b');
add('coding-board', '#0f766e', '#facc15'); add('circuit-kit', '#e11d48', '#2563eb'); add('abacus', '#e11d48', '#facc15'); add('math-blocks', '#2563eb', '#f97316'); add('cube-puzzle', '#1f2937', '#f97316'); add('jigsaw', '#0ea5e9', '#f97316'); add('chess', '#7c4a21', '#f0d2a0');
add('brain-game', '#7c3aed', '#facc15', { label: 'Brain Games' }); add('montessori-board', '#e11d48', '#2563eb'); add('stacking-tower', '#e11d48', '#facc15'); add('shape-sorter', '#2563eb', '#facc15');

add('stapler', '#dc2626', '#1f2937'); add('punch', '#1d4ed8', '#1f2937'); add('desk-set', '#1f2937', '#f59e0b'); add('tape', '#e0c79a', '#38bdf8', { count: 3 }); add('toner', '#1f2937', '#0ea5e9', { label: 'Toner 88A' }); add('ink-bottle', '#1f2937', '#0ea5e9', { label: 'Black Ink' });
add('box-file', '#1d4ed8', '#facc15', { label: 'Box File' }); add('lever-arch', '#dc2626', '#1d4ed8', { label: 'A4', count: 3 }); add('lamination', '#0ea5e9', '#facc15', { label: 'A4 125 mic' }); add('label-sheets', '#7c3aed', '#f59e0b', { label: '24 labels' }); add('school-kit', '#5b14d6', '#ffc42e', { label: 'School Kit' });
add('whiteboard', '#cbd5e1', '#2563eb'); add('duster', '#1d4ed8', '#b45309'); add('chalk', '#16a34a', '#fde047', { label: 'Chalk' }); add('notice-board', '#b45309', '#e11d48'); add('book-rack', '#c98b4b', '#1d4ed8'); add('library-cards', '#b45309', '#1d4ed8', { label: 'Library Card' });
add('barcode-labels', '#1f2937', '#e11d48'); add('combo-box', '#5b14d6', '#ffc42e', { label: 'Exam Combo' }); add('mystery-kind', '#0f766e', '#facc15', { name: 'Unlisted product' });

// Variants picked from the product name.
add('headphones', '#111827', '#ef4444', { name: 'Headset with Boom Mic' }); add('calculator', '#475569', '#f97316', { name: 'Desktop Calculator with GST Keys' }); add('sharpener', '#0891b2', '#fde047', { name: 'Rotary Sharpener' }); add('study-lamp', '#111827', '#fde047', { name: 'Clip-On Reading Light' });
add('lunch-box', '#1f2937', '#f59e0b', { name: 'Insulated Lunch Bag', count: 3 }); add('lunch-box', '#cbd5e1', '#0ea5e9', { name: 'Steel Lunch Box' }); add('bottle', '#94a3b8', '#1e293b', { name: 'Steel Bottle' }); add('id-card', '#1d4ed8', '#ffffff', { count: 2 });
add('math-blocks', '#ef4444', '#3b82f6', { name: 'Fraction Tiles' }); add('math-blocks', '#f97316', '#22c55e', { name: 'Interlocking Counting Cubes' }); add('math-blocks', '#a855f7', '#06b6d4', { name: 'Geometric Solids' }); add('jigsaw', '#f97316', '#16a34a', { label: 'MAP PUZZLE' }); add('circuit-kit', '#22c55e', '#facc15', { label: '60 Projects' });
add('loose-sheets', '#ecfdf5', '#10b981', { label: 'Graph 1 mm' }); add('paper-ream', '#f97316', '#fff7ed', { label: '5 Reams', count: 5 }); add('ink-bottle', '#0891b2', '#db2777', { count: 4 }); add('duster', '#2563eb', '#f8fafc', { name: 'Whiteboard Dusters', count: 4 }); add('chalk', '#f8fafc', '#16a34a', { name: 'White Chalk' });
add('notice-board', '#15803d', '#cbd5e1', { name: 'Felt Notice Board' }); add('whiteboard', '#ffffff', '#64748b', { label: 'E = mc²' }); add('pen-set', '#2563eb', '#ffc42e', { name: 'Assorted Pens', count: 8 });

process.stdout.write(JSON.stringify(P, null, 1));
