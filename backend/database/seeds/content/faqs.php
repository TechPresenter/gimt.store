<?php

declare(strict_types=1);

// topic => [[question, answer]…]; the first question of a topic decides where the topic stands
return [
    'Orders' => [
        ['How do I place an order?', '<p>Add products to the cart, open the cart and choose <strong>Checkout</strong>. Sign in or create an account, pick a delivery address and a delivery option, then pay online or choose cash on delivery where it is available. You will get a confirmation by e-mail with your order number.</p>'],
        ['How can I track my order?', '<p>Open <a href="/track-order">Track Order</a> and enter your order number with the e-mail or mobile number used for the order. If you have an account, every order with its status is also under <a href="/account/orders">My orders</a>. The courier and tracking number appear as soon as the parcel is shipped.</p>'],
        ['Can I cancel my order?', '<p>Yes, until we start packing it. Open the order under <a href="/account/orders">My orders</a> and choose <strong>Cancel order</strong>. If you have paid online, we refund the amount to the payment method you used. Once the parcel is packed or shipped, please contact us or request a return after delivery.</p>'],
        ['Can I change the address or the products after ordering?', '<p>An order cannot be edited once it is placed. If it has not been packed yet, cancel it and order again with the correct details. For a small correction in the address, write to us quickly with your order number and we will try to help before dispatch.</p>'],
    ],
    'Payments' => [
        ['Which payment methods can I use?', '<p>You can pay online by UPI, debit card, credit card, net banking or wallet through our payment partner Cashfree. The options you see at checkout are the ones available for your order. Card and bank details are entered on the payment partner’s secure page and are never stored by GIMT.Store.</p>'],
        ['Is cash on delivery available?', '<p>Yes, for most PIN codes and for orders up to ₹10,000 with physical products. Orders with e-books or other digital products must be paid online. Check your PIN code on any product page to see whether cash on delivery is offered there.</p>'],
        ['My money was deducted but the order is not confirmed. What now?', '<p>Please wait a few minutes and refresh the order page, because some banks confirm late. If the payment succeeds, the order is confirmed by itself. If it fails, banks normally return the amount automatically. Contact us with the order number if nothing has changed by the next working day.</p>'],
        ['Will I get an invoice?', '<p>Yes. You can view and print the invoice from the order page once the order is confirmed; for cash on delivery it appears when we start preparing the parcel. If checkout offers a business invoice, enter your GSTIN and business name there. They cannot be added later.</p>'],
    ],
    'Shipping' => [
        ['How much does delivery cost?', '<p>Standard delivery is free when the physical products in your order come to ₹499 or more after discounts. Below that it starts at ₹49 for parcels up to 1 kg, with a small charge for extra weight. Remote PIN codes can have an added charge, which you see before you pay. Details are in our <a href="/policies/shipping">shipping policy</a>.</p>'],
        ['How long does delivery take?', '<p>Standard delivery usually takes 3 to 7 days and express delivery 1 to 3 days after the order is confirmed. Remote areas can take longer. Enter your PIN code on a product page for an estimate.</p>'],
        ['Do you deliver to my area?', '<p>We deliver to most PIN codes in India. Enter yours on a product page or at checkout. At present we do not deliver to army and field post office PIN codes or outside India.</p>'],
        ['What if nobody is at home when the courier comes?', '<p>The courier normally calls and tries again on another day. Keep your phone reachable and add a landmark to the address. If the parcel comes back to us because it could not be delivered, we will contact you about sending it again or refunding it.</p>'],
    ],
    'Returns' => [
        ['What is your return policy?', '<p>You can request a return within 7 days of delivery if a product is damaged, defective, incomplete, wrong or not as described, or if you do not need it and it is unused with its original packaging. Digital products cannot be returned. Please read the <a href="/policies/returns">returns and refunds policy</a> for all conditions.</p>'],
        ['How do I request a return?', '<p>Open the delivered order under <a href="/account/orders">My orders</a>, choose <strong>Return</strong> next to the product, select the quantity and a reason, and describe the problem. Photos help us decide faster; you can send them by e-mail with the order number. We then approve the request and tell you how the product comes back to us.</p>'],
        ['When will I get my refund?', '<p>We start the refund after the returned product has reached us and has been checked, or right after a paid order is cancelled. Online payments go back to the original payment method, and banks usually need 5 to 7 working days to show the amount. For cash on delivery orders we ask for your bank account or UPI details.</p>'],
        ['I received a damaged or wrong product. What should I do?', '<p>We are sorry about that. Please request a return within 7 days and choose the matching reason. Keep the product and the packaging, and take clear photos. You do not pay for the return of a damaged, defective or wrong product.</p>'],
    ],
    'E-books' => [
        ['How do I download my e-book?', '<p>After the payment, open <a href="/account/library">My library</a> in your account and choose <strong>Download</strong>. For your safety each download link works for a short time only. If it has expired, simply choose Download again.</p>'],
        ['How many times can I download a file?', '<p>Each purchase can be downloaded 10 times, which is enough to move it to a new phone or laptop. The number left is shown next to the title. If you run out for a good reason, write to us.</p>'],
        ['Can I return an e-book or share it with friends?', '<p>Digital products cannot be returned after the files are available, so please look at the free sample first. If a file is damaged or does not open, we will fix it or refund you. The licence is for one person: sharing or uploading the files is not allowed.</p>'],
    ],
    'Bulk Orders' => [
        ['How do bulk orders for schools and colleges work?', '<p>Fill in the <a href="/bulk-order">bulk order form</a> with the products, quantities, city and the date you need them. Our institutional team checks stock and prices and sends you a quotation. You can follow its status under <a href="/account/quotes">My quotes</a> if you were signed in when you sent it.</p>'],
        ['Is there a minimum quantity?', '<p>There is no fixed minimum, but the form is meant for larger or customised requirements such as class sets, library lists and student kits. For smaller quantities the normal checkout is faster.</p>'],
        ['Can you prepare customised kits?', '<p>Yes. We can combine books and stationery class-wise, and discuss labels or printing for larger quantities. Describe what should be in one kit and how many you need, and mention any budget. Laboratories can ask for <a href="/bulk-order?kind=lab_stem_kits">STEM and lab kits</a>.</p>'],
    ],
    'Account' => [
        ['Do I need an account to buy?', '<p>Yes. The account keeps your orders, invoices, addresses and e-books in one place. You can fill your cart first and create the account at checkout; the cart stays as it is.</p>'],
        ['I forgot my password. How do I reset it?', '<p>Choose <a href="/forgot-password">Forgot password</a> on the sign-in page and enter your e-mail address. We send you a link that is valid for a limited time. Please check the spam folder if it does not arrive within a few minutes.</p>'],
        ['How do I change my details or close my account?', '<p>You can change your name, mobile number, password and addresses under <a href="/account/profile">My account</a>. To close the account, write to us from your registered e-mail address. We delete your personal data except for records that the law requires us to keep, such as invoices.</p>'],
    ],
];
