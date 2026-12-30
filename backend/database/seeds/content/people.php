<?php

declare(strict_types=1);

// Invented people. Addresses use example.com, phone numbers are the fictitious 90000 000xx series.
return [
    // [name, e-mail, role]; the first one is the main account, the others are examples of each role
    'staff' => [
        ['Shop Owner', 'admin@gimt.store', 'super_admin'],
        ['Meera Sinha', 'manager@gimt.store', 'manager'],
        ['Rohit Bansal', 'catalog@gimt.store', 'catalog'],
        ['Kavita Rawat', 'orders@gimt.store', 'orders'],
        ['Suresh Pillai', 'accounts@gimt.store', 'accounts'],
        ['Nisha Thomas', 'care@gimt.store', 'support'],
    ],

    // The customer the client signs in with, then 40 others: [name, line 1, line 2, city, state, PIN code, avatar number or null]
    'demo' => ['Ananya Verma', 'Flat 304, Tulip Residency', 'Sector 12', 'Noida', 'Uttar Pradesh', '201301', 1],
    'customers' => [
        ['Aarav Sharma', '21, Shanti Kunj', 'Near City Park', 'Jaipur', 'Rajasthan', '302015', 2],
        ['Priya Nair', 'House 8, Lake View Lane', null, 'Kochi', 'Kerala', '682020', 3],
        ['Rahul Yadav', '45/2, Civil Lines', null, 'Prayagraj', 'Uttar Pradesh', '211001', 4],
        ['Sneha Kulkarni', 'Flat 12, Sai Heights', 'Kothrud', 'Pune', 'Maharashtra', '411038', 5],
        ['Mohammed Irfan', '7, Garden Street', 'Tolichowki', 'Hyderabad', 'Telangana', '500008', 6],
        ['Pooja Kumari', 'Quarter 18, Block C', 'Kankarbagh', 'Patna', 'Bihar', '800020', 7],
        ['Arjun Reddy', '3-14, Temple Road', null, 'Vijayawada', 'Andhra Pradesh', '520010', 8],
        ['Simran Kaur', '112, Model Colony', null, 'Ludhiana', 'Punjab', '141002', 9],
        ['Vikram Singh Rathore', '9, Palace Road', null, 'Udaipur', 'Rajasthan', '313001', 10],
        ['Divya Menon', 'Flat 5B, Palm Grove', 'Indiranagar', 'Bengaluru', 'Karnataka', '560038', 11],
        ['Karthik Subramanian', '27, Second Cross Street', 'Adyar', 'Chennai', 'Tamil Nadu', '600020', 12],
        ['Neha Gupta', 'B-61, Ashok Enclave', null, 'Lucknow', 'Uttar Pradesh', '226010', 13],
        ['Sourav Das', '14, Station Road', 'Behala', 'Kolkata', 'West Bengal', '700034', 14],
        ['Fatima Sheikh', '201, Noor Apartments', 'Mira Road', 'Thane', 'Maharashtra', '401107', 15],
        ['Aditya Mishra', '33, Vidya Vihar', null, 'Bhopal', 'Madhya Pradesh', '462016', 16],
        ['Ritika Jain', '78, Saket Nagar', null, 'Indore', 'Madhya Pradesh', '452018', 17],
        ['Harsh Patel', '16, Surya Bungalows', 'Satellite', 'Ahmedabad', 'Gujarat', '380015', 18],
        ['Ishita Banerjee', 'Flat 3C, Green Court', 'Salt Lake', 'Kolkata', 'West Bengal', '700091', 19],
        ['Manish Kumar', 'Ward 6, Main Road', null, 'Gaya', 'Bihar', '823001', 20],
        ['Deepika Joshi', '52, Hill View', null, 'Dehradun', 'Uttarakhand', '248001', 21],
        ['Yash Agarwal', '24, Kamla Nagar', null, 'Agra', 'Uttar Pradesh', '282005', 22],
        ['Lakshmi Iyer', '18, Gandhi Street', null, 'Coimbatore', 'Tamil Nadu', '641012', 23],
        ['Ankit Tiwari', 'House 77, Shivpuri', null, 'Varanasi', 'Uttar Pradesh', '221005', null],
        ['Tanvi Deshmukh', '6, Laxmi Niwas', 'Dharampeth', 'Nagpur', 'Maharashtra', '440010', null],
        ['Rajesh Meena', '41, Adarsh Colony', null, 'Kota', 'Rajasthan', '324005', null],
        ['Shreya Ghosh', '9A, Lake Road', null, 'Siliguri', 'West Bengal', '734001', null],
        ['Imran Khan', '88, New Market Road', null, 'Aligarh', 'Uttar Pradesh', '202001', null],
        ['Bhavna Solanki', '31, Shreeji Society', 'Alkapuri', 'Vadodara', 'Gujarat', '390007', null],
        ['Gaurav Chauhan', '10, Officers Lane', null, 'Shimla', 'Himachal Pradesh', '171001', null],
        ['Anjali Roy', 'House 22, Kanke Road', null, 'Ranchi', 'Jharkhand', '834008', null],
        ['Nikhil Hegde', '102, Coral Homes', null, 'Mangaluru', 'Karnataka', '575003', null],
        ['Sunita Devi', '15, Rajendra Nagar', null, 'Muzaffarpur', 'Bihar', '842001', null],
        ['Abhishek Sahu', '66, Shankar Nagar', null, 'Raipur', 'Chhattisgarh', '492007', null],
        ['Kritika Malhotra', '4, Rose Garden Estate', 'Sector 21', 'Chandigarh', 'Chandigarh', '160022', null],
        ['Pranav Kale', 'Flat 9, Shree Complex', null, 'Nashik', 'Maharashtra', '422005', null],
        ['Rubina Ansari', '71, College Road', null, 'Gorakhpur', 'Uttar Pradesh', '273001', null],
        ['Tenzin Dolma', '5, Monastery Road', null, 'Gangtok', 'Sikkim', '737101', null],
        ['Biswajit Mohanty', 'Plot 40, Kharavela Nagar', null, 'Bhubaneswar', 'Odisha', '751001', null],
        ['Hitesh Borah', '19, River Side', null, 'Guwahati', 'Assam', '781001', null],
        ['Sakshi Arora', '27, Rajouri Enclave', null, 'New Delhi', 'Delhi', '110027', null],
    ],
];
