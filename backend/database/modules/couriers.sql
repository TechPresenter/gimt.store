-- Parcels booked with a shipping partner (Shiprocket, Shipway, Shadowfax). A parcel that was handed over also has its row
-- in shipments, the same as one that staff entered by hand.

CREATE TABLE courier_bookings (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  order_id INT UNSIGNED NOT NULL,
  shipment_id INT UNSIGNED NULL,              -- once the courier has collected it
  partner VARCHAR(20) NOT NULL,
  reference VARCHAR(50) NOT NULL,             -- our number at the partner: order number and attempt
  open_order_id INT UNSIGNED NULL,            -- the order while this booking is open: an order has one open booking at most
  -- booking = the request is on its way, unclear = no answer: it may be booked, refused = nothing was booked
  status ENUM('booking','unclear','refused','booked','picked_up','in_transit','out_for_delivery','failed','coming_back','cancelling','delivered','returned','cancelled','lost') NOT NULL DEFAULT 'booking',
  partner_order_id VARCHAR(40) NULL,
  partner_shipment_id VARCHAR(40) NULL,
  courier_id VARCHAR(20) NULL,
  courier_name VARCHAR(80) NULL,
  awb VARCHAR(40) NULL,
  tracking_url VARCHAR(300) NULL,
  label_url VARCHAR(500) NULL,
  label_file VARCHAR(80) NULL,                -- name below storage/labels
  weight_grams INT UNSIGNED NOT NULL,
  length_cm SMALLINT UNSIGNED NOT NULL,
  breadth_cm SMALLINT UNSIGNED NOT NULL,
  height_cm SMALLINT UNSIGNED NOT NULL,
  cod_amount DECIMAL(12,2) NOT NULL DEFAULT 0,
  charge DECIMAL(10,2) NULL,                  -- the price the partner named before booking
  is_test TINYINT(1) NOT NULL DEFAULT 0,      -- booked in the test system of the partner
  pickup_at DATETIME NULL,
  eta DATE NULL,
  last_text VARCHAR(300) NULL,                -- the partner's own words about the present state
  problem VARCHAR(500) NULL,                  -- what staff should know or do
  checked_at DATETIME NULL,
  next_check_at DATETIME NULL,                -- null = nothing left to ask
  failures TINYINT UNSIGNED NOT NULL DEFAULT 0, -- questions without an answer in a row
  created_by INT UNSIGNED NULL,
  booked_at DATETIME NULL,
  closed_at DATETIME NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY ux_cb_reference (partner, reference),
  UNIQUE KEY ux_cb_open (open_order_id),
  KEY ix_cb_order (order_id),
  KEY ix_cb_awb (awb),
  KEY ix_cb_due (next_check_at),
  KEY ix_cb_status (status, id),
  CONSTRAINT fk_cb_order FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE,
  CONSTRAINT fk_cb_shipment FOREIGN KEY (shipment_id) REFERENCES shipments(id) ON DELETE SET NULL,
  CONSTRAINT fk_cb_staff FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE courier_events (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  booking_id INT UNSIGNED NOT NULL,
  event_key CHAR(40) NOT NULL,                -- sha1 of time, code and text: the partner tells the same thing many times
  code VARCHAR(40) NOT NULL,
  text VARCHAR(300) NOT NULL,
  location VARCHAR(120) NULL,
  state VARCHAR(20) NULL,                     -- Gimt\Courier\State
  happened_at DATETIME NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY ux_ce_event (booking_id, event_key),
  KEY ix_ce_time (booking_id, happened_at),
  CONSTRAINT fk_ce_booking FOREIGN KEY (booking_id) REFERENCES courier_bookings(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
