<?php

declare(strict_types=1);

// Orders with a story; the rest is made up around them. "days" = age, "until" = the status where the order stops.
// Everything also stops at the present moment, whatever comes first.
return [
    'scripted' => [
        // The demo customer's account shows one order of every kind.
        ['customer' => 'Ananya Verma', 'days' => 52, 'items' => ['GS-BK-0006' => 1, 'GS-BK-0096' => 1, 'GS-ST-0028' => 2], 'coupon' => 'WELCOME10'],
        ['customer' => 'Ananya Verma', 'days' => 41, 'items' => ['GS-EB-0007' => 1, 'GS-EB-0025' => 1]],
        ['customer' => 'Ananya Verma', 'days' => 30, 'items' => ['GS-SE-0015' => 1, 'GS-SE-0018' => 1], 'return' => ['GS-SE-0015', 1, 'Damaged or defective', 'The lamp does not switch on, even after charging it for a night.', 'refunded']],
        ['customer' => 'Ananya Verma', 'days' => 22, 'items' => ['GS-BK-0011' => 1, 'GS-ST-0007' => 1], 'until' => 'cancelled', 'reason' => 'I want to change the items or the address'],
        ['customer' => 'Ananya Verma', 'days' => 17, 'items' => ['GS-BK-0011' => 1, 'GS-BK-0012' => 1, 'GS-ST-0007' => 1], 'cod' => true],
        ['customer' => 'Ananya Verma', 'days' => 10, 'items' => ['GS-EB-0045' => 1], 'coupon' => 'STUDENT50'],
        ['customer' => 'Ananya Verma', 'days' => 8, 'items' => ['GS-AR-0002' => 1, 'GS-AR-0007' => 1, 'GS-BK-0104' => 1]],
        ['customer' => 'Ananya Verma', 'days' => 3, 'items' => ['GS-SE-0001' => 1, 'GS-SE-0011' => 1], 'until' => 'shipped'],
        ['customer' => 'Ananya Verma', 'days' => 0, 'items' => ['GS-BK-0098' => 1, 'GS-ST-0006' => 2, 'GS-BK-0010' => 1]],

        // Purchases behind the reviews on the homepage
        ['customer' => 'Aarav Sharma', 'days' => 59, 'items' => ['GS-BK-0002' => 1, 'GS-BK-0010' => 1]],
        ['customer' => 'Karthik Subramanian', 'days' => 45, 'items' => ['GS-SE-0001' => 1, 'GS-EL-0016' => 1]],
        ['customer' => 'Sneha Kulkarni', 'days' => 39, 'items' => ['GS-SK-0005' => 1, 'GS-AR-0024' => 1]],
        ['customer' => 'Arjun Reddy', 'days' => 32, 'items' => ['GS-BK-0006' => 1, 'GS-ST-0006' => 1]],
        ['customer' => 'Simran Kaur', 'days' => 27, 'items' => ['GS-EB-0036' => 1]],
        ['customer' => 'Divya Menon', 'days' => 23, 'items' => ['GS-ST-0019' => 1, 'GS-BK-0032' => 1]],

        // Returns in every stage: [sku, qty, reason, details, how far it gets]
        ['customer' => 'Priya Nair', 'days' => 8, 'items' => ['GS-SE-0012' => 2, 'GS-BK-0050' => 1], 'return' => ['GS-SE-0012', 1, 'Damaged or defective', 'The cap of one bottle is cracked and it leaks.', 'requested']],
        ['customer' => 'Sourav Das', 'days' => 9, 'items' => ['GS-EL-0014' => 1, 'GS-ST-0024' => 2], 'cod' => true, 'return' => ['GS-EL-0014', 1, 'Not as described', 'The cable is shorter than written in the specifications.', 'requested']],
        ['customer' => 'Harsh Patel', 'days' => 10, 'items' => ['GS-BK-0082' => 1, 'GS-EL-0019' => 1], 'return' => ['GS-EL-0019', 1, 'I do not need it any more', null, 'requested']],
        ['customer' => 'Rajesh Meena', 'days' => 12, 'items' => ['GS-BK-0016' => 1, 'GS-BK-0017' => 1], 'return' => ['GS-BK-0016', 1, 'Wrong product received', 'I got last year’s edition instead of the new one.', 'approved']],
        ['customer' => 'Manish Kumar', 'days' => 17, 'items' => ['GS-SK-0013' => 1, 'GS-ST-0009' => 1], 'return' => ['GS-SK-0013', 1, 'Pages or parts are missing', 'The packet with the resistors was not in the box.', 'received']],
        ['customer' => 'Ritika Jain', 'days' => 25, 'items' => ['GS-AR-0011' => 1, 'GS-AR-0013' => 1, 'GS-AR-0015' => 1], 'return' => ['GS-AR-0011', 1, 'Damaged or defective', 'Two tubes were open and the colour had dried.', 'refunded']],
        ['customer' => 'Fatima Sheikh', 'days' => 34, 'items' => ['GS-SE-0002' => 1, 'GS-SE-0008' => 1], 'cod' => true, 'return' => ['GS-SE-0008', 1, 'Not as described', 'The box is smaller than I expected from the picture.', 'refunded']],
        ['customer' => 'Deepika Joshi', 'days' => 44, 'items' => ['GS-BK-0095' => 2, 'GS-BK-0099' => 1], 'return' => ['GS-BK-0095', 1, 'I do not need it any more', 'Ordered two copies by mistake.', 'refunded']],
        ['customer' => 'Mohammed Irfan', 'days' => 48, 'items' => ['GS-EL-0022' => 1], 'return' => ['GS-EL-0022', 1, 'Damaged or defective', 'It does not hold a charge.', 'refunded']],
        ['customer' => 'Divya Menon', 'days' => 36, 'items' => ['GS-SK-0010' => 1], 'return' => ['GS-SK-0010', 1, 'I do not need it any more', 'My college gave us the same kit. The box is unopened.', 'refunded']],
        ['customer' => 'Bhavna Solanki', 'days' => 21, 'items' => ['GS-BK-0077' => 1], 'cod' => true, 'return' => ['GS-BK-0077', 1, 'Wrong product received', 'This is a different title.', 'refunded']],
        ['customer' => 'Kritika Malhotra', 'days' => 29, 'items' => ['GS-AR-0023' => 1, 'GS-ST-0030' => 1], 'return' => ['GS-AR-0023', 1, 'I do not need it any more', 'We have used it twice and would like to send it back.', 'rejected', 'The colours and brushes have been used.']],

        // Work for today: something to pack, to ship, to deliver and to refund
        ['customer' => 'Biswajit Mohanty', 'days' => 2, 'items' => ['GS-BK-0065' => 1, 'GS-BK-0066' => 1], 'until' => 'processing'],
        ['customer' => 'Sakshi Arora', 'days' => 2, 'items' => ['GS-SE-0021' => 2, 'GS-SE-0023' => 1, 'GS-ST-0015' => 1], 'cod' => true, 'until' => 'processing'],
        ['customer' => 'Sunita Devi', 'days' => 3, 'items' => ['GS-BK-0057' => 1, 'GS-BK-0064' => 1], 'cod' => true, 'until' => 'packed'],
        ['customer' => 'Pranav Kale', 'days' => 3, 'items' => ['GS-EL-0003' => 1, 'GS-ST-0027' => 2], 'until' => 'packed'],
        ['customer' => 'Nikhil Hegde', 'days' => 6, 'items' => ['GS-SK-0020' => 2, 'GS-SK-0022' => 1], 'until' => 'out_for_delivery'],
        ['customer' => 'Gaurav Chauhan', 'days' => 7, 'items' => ['GS-SK-0006' => 1], 'until' => 'out_for_delivery'],
        ['customer' => 'Tanvi Deshmukh', 'days' => 2, 'items' => ['GS-SE-0022' => 1, 'GS-SE-0024' => 1], 'until' => 'cancelled', 'reason' => 'I ordered by mistake', 'refund' => false],
    ],

    'cancel_reasons' => ['I ordered by mistake' => 4, 'I want to change the items or the address' => 3, 'I found a better price' => 2, 'Delivery takes too long' => 2],
    'customer_notes' => ['Please call before delivery.', 'Leave the parcel with the security guard.', 'It is a gift, please pack it well.', 'Deliver after 4 PM if possible.', 'Needed before Monday, thank you.'],
    'couriers' => ['Delhivery' => 5, 'DTDC' => 3, 'Blue Dart' => 3, 'India Post' => 2],
    'payment_methods' => ['upi' => 68, 'debit_card' => 13, 'credit_card' => 10, 'net_banking' => 6, 'wallet' => 3],
];
