<?php
declare(strict_types=1);

namespace Gimt\Courier;

/** One parcel as every partner needs it: amounts in paise, weight in grams, sizes in whole centimetres. */
final readonly class Parcel
{
    /**
     * @param string $reference number of this attempt at the partner: letters, digits and hyphens, never used twice
     * @param int $codAmount what the courier collects; 0 = already paid
     * @param int $value worth of the goods inside
     * @param int $shipping delivery and cash fee the customer pays, contained in codAmount
     * @param int $discount coupon discount on the goods inside
     * @param list<array{name: string, sku: string, hsn: ?string, qty: int, price: int, tax_rate: float}> $items physical goods; price of one piece with GST, before the discount
     * @param array{name: string, phone: string, email: string, line1: string, line2: string, city: string, state: string, pincode: string} $customer phone = 10 digits
     * @param array{name: string, phone: string, line1: string, line2: string, city: string, state: string, pincode: string} $sender phone = 10 digits
     */
    public function __construct(
        public string $reference,
        public string $orderedAt,
        public int $codAmount,
        public int $value,
        public int $shipping,
        public int $discount,
        public array $items,
        public array $customer,
        public array $sender,
        public int $weightGrams,
        public int $lengthCm,
        public int $breadthCm,
        public int $heightCm,
    ) {
    }

    public function isCod(): bool
    {
        return $this->codAmount > 0;
    }
}
