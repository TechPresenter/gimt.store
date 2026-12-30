<?php
declare(strict_types=1);

namespace Gimt\Seo\Audit;

/**
 * Checks JSON-LD against what Google asks for in its own documentation (December 2026): "missing" are fields a rich
 * result cannot do without, "advice" are fields Google recommends. Types Google shows nothing for are only read.
 */
final class JsonLdCheck
{
    private const ORGANIZATIONS = ['Organization', 'OnlineStore', 'OnlineBusiness', 'Corporation', 'EducationalOrganization'];
    private const SHOPS = ['LocalBusiness', 'Store', 'BookStore', 'OfficeEquipmentStore', 'ElectronicsStore', 'ComputerStore', 'ToyStore'];
    private const ARTICLES = ['Article', 'BlogPosting', 'NewsArticle'];

    /** @var list<array{type: string, level: 'missing'|'advice', text: string}> */
    private array $findings = [];
    /** @var list<string> */
    private array $types = [];

    private function __construct()
    {
    }

    /**
     * @param list<string> $blocks the content of every application/ld+json script of a page
     * @return array{types: list<string>, findings: list<array{type: string, level: string, text: string}>}
     */
    public static function page(array $blocks): array
    {
        $check = new self();
        foreach ($blocks as $block) {
            $data = json_decode($block, true);
            if (!is_array($data)) {
                $check->add('JSON-LD', 'missing', 'A block cannot be read: ' . strtolower(json_last_error_msg()) . '.');
                continue;
            }
            foreach (array_is_list($data) ? $data : ($data['@graph'] ?? [$data]) as $node) {
                $check->node((array) $node, (array_is_list($data) ? $node['@context'] ?? '' : $data['@context'] ?? ''));
            }
        }
        return ['types' => $check->types, 'findings' => $check->findings];
    }

    private function node(array $node, mixed $context): void
    {
        $types = array_values(array_filter((array) ($node['@type'] ?? []), 'is_string'));
        if ($types === []) {
            $this->add('JSON-LD', 'missing', 'A block has no @type.');
            return;
        }
        if (!is_string($context) || !preg_match('#^https?://(www\.)?schema\.org/?$#', $context)) {
            $this->add($types[0], 'missing', '"@context" is not https://schema.org.');
        }
        array_push($this->types, ...$types);
        $is = static fn (array $names): bool => array_intersect($types, $names) !== [];
        match (true) {
            in_array('Product', $types, true) => $this->product($node),
            in_array('BreadcrumbList', $types, true) => $this->breadcrumbs($node),
            $is(self::ARTICLES) => $this->recommend($node, $types[0], ['headline', 'image', 'datePublished', 'author']),
            $is(self::SHOPS) => $this->shop($node, $types[0]),
            $is(self::ORGANIZATIONS) => $this->organization($node, $types[0]),
            in_array('WebSite', $types, true) => $this->demand($node, 'WebSite', ['name', 'url']),
            default => null,
        };
    }

    private function product(array $node): void
    {
        $this->demand($node, 'Product', ['name', 'image']);
        if (self::isEmpty($node, 'offers') && self::isEmpty($node, 'review') && self::isEmpty($node, 'aggregateRating')) {
            $this->add('Product', 'missing', 'One of "offers", "review" or "aggregateRating" is needed.');
        }
        $this->recommend($node, 'Product', ['description', 'brand']);
        if (array_filter(['gtin', 'gtin8', 'gtin12', 'gtin13', 'gtin14', 'isbn', 'mpn', 'sku'], static fn (string $key): bool => !self::isEmpty($node, $key)) === []) {
            $this->add('Product', 'advice', 'No product number (ISBN, GTIN, MPN or SKU).');
        }
        foreach (self::items($node['offers'] ?? []) as $offer) {
            $this->offer($offer);
        }
        if (is_array($rating = $node['aggregateRating'] ?? null)) {
            $this->demand($rating, 'AggregateRating', ['ratingValue']);
            if (self::isEmpty($rating, 'ratingCount') && self::isEmpty($rating, 'reviewCount')) {
                $this->add('AggregateRating', 'missing', '"ratingCount" or "reviewCount" is missing.');
            }
        }
    }

    private function offer(array $offer): void
    {
        $price = $offer['price'] ?? $offer['lowPrice'] ?? $offer['priceSpecification']['price'] ?? null;
        if (!is_numeric($price) || $price <= 0) {
            $this->add('Offer', 'missing', '"price" has to be a number above zero.');
        }
        $currency = $offer['priceCurrency'] ?? $offer['priceSpecification']['priceCurrency'] ?? '';
        if (!is_string($currency) || !preg_match('/^[A-Z]{3}$/', $currency)) {
            $this->add('Offer', 'missing', '"priceCurrency" has to be a code such as INR.');
        }
        $this->recommend($offer, 'Offer', ['availability', 'url']);
        foreach (self::items($offer['shippingDetails'] ?? []) as $shipping) {
            if (!self::isEmpty($shipping, 'hasShippingService')) {
                continue; // points to the delivery terms of the whole shop
            }
            $this->demand($shipping, 'OfferShippingDetails', ['shippingDestination', 'shippingRate', 'deliveryTime']);
        }
        foreach (self::items($offer['hasMerchantReturnPolicy'] ?? []) as $policy) {
            $this->returnPolicy($policy);
        }
    }

    private function returnPolicy(array $policy): void
    {
        $isReference = array_keys($policy) === ['@id'];
        if ($isReference || (!isset($policy['applicableCountry']) && isset($policy['merchantReturnLink']))) {
            return;
        }
        $this->demand($policy, 'MerchantReturnPolicy', ['applicableCountry', 'returnPolicyCategory']);
        if (str_ends_with((string) ($policy['returnPolicyCategory'] ?? ''), 'MerchantReturnFiniteReturnWindow') && !is_numeric($policy['merchantReturnDays'] ?? null)) {
            $this->add('MerchantReturnPolicy', 'missing', '"merchantReturnDays" is missing.');
        }
    }

    private function breadcrumbs(array $node): void
    {
        $items = self::items($node['itemListElement'] ?? []);
        if (count($items) < 2) {
            $this->add('BreadcrumbList', 'missing', 'At least two steps are needed.');
        }
        foreach ($items as $i => $item) {
            $name = $item['name'] ?? $item['item']['name'] ?? '';
            if ($name === '' || !is_int($item['position'] ?? null) || (($item['item'] ?? '') === '' && $i < count($items) - 1)) {
                $this->add('BreadcrumbList', 'missing', 'Step ' . ($i + 1) . ' needs a name, a position and an address.');
            }
        }
    }

    private function shop(array $node, string $type): void
    {
        $this->demand($node, $type, ['name', 'address']);
        $this->recommend($node, $type, ['telephone', 'openingHoursSpecification', 'geo', 'url']);
    }

    private function organization(array $node, string $type): void
    {
        $this->recommend($node, $type, ['name', 'url']);
        foreach (self::items($node['hasMerchantReturnPolicy'] ?? []) as $policy) {
            $this->returnPolicy($policy);
        }
        foreach (self::items($node['hasShippingService'] ?? []) as $service) {
            $conditions = self::items($service['shippingConditions'] ?? []);
            if ($conditions === []) {
                $this->add('ShippingService', 'missing', '"shippingConditions" is missing.');
            }
            foreach ($conditions as $condition) {
                if (($condition['doesNotShip'] ?? false) !== true && !isset($condition['shippingRate']['value']) && !isset($condition['shippingRate']['maxValue'])) {
                    $this->add('ShippingService', 'missing', 'A condition has no "shippingRate".');
                }
            }
        }
    }

    /** @param list<string> $fields */
    private function demand(array $node, string $type, array $fields): void
    {
        foreach ($fields as $field) {
            if (self::isEmpty($node, $field)) {
                $this->add($type, 'missing', "\"$field\" is missing.");
            }
        }
    }

    /** @param list<string> $fields */
    private function recommend(array $node, string $type, array $fields): void
    {
        foreach ($fields as $field) {
            if (self::isEmpty($node, $field)) {
                $this->add($type, 'advice', "\"$field\" is recommended.");
            }
        }
    }

    private function add(string $type, string $level, string $text): void
    {
        $finding = ['type' => $type, 'level' => $level, 'text' => $text];
        if (!in_array($finding, $this->findings, true)) {
            $this->findings[] = $finding;
        }
    }

    private static function isEmpty(array $node, string $field): bool
    {
        return in_array($node[$field] ?? null, [null, '', []], true);
    }

    /** One object or a list of objects. @return list<array> */
    private static function items(mixed $value): array
    {
        return is_array($value) ? array_values(array_filter(array_is_list($value) ? $value : [$value], 'is_array')) : [];
    }
}
