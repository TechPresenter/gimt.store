<?php

declare(strict_types=1);

// Writes the catalogue as the input of tools/product-art/generate.mjs:
//   php backend/database/seeds/artwork/products-json.php products.json

use Gimt\Seed\Data;

require __DIR__ . '/../../../src/bootstrap.php';

$target = $argv[1] ?? exit("Usage: php products-json.php <products.json>\n");
$products = array_map(static fn (array $p): array => ['sku' => $p['sku'], 'name' => $p['name'], 'art' => $p['art']], Data::products());
file_put_contents($target, json_encode($products, JSON_UNESCAPED_UNICODE | JSON_THROW_ON_ERROR));
echo count($products) . " products written to $target\n";
