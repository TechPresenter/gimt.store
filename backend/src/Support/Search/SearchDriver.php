<?php
declare(strict_types=1);

namespace Gimt\Support\Search;

interface SearchDriver
{
    /** "mysql" or "meilisearch" */
    public function name(): string;

    /** Ranked ids of visible products for what a shopper typed: names, authors, publishers, subjects, ISBN or SKU. */
    public function search(string $query, int $limit = 1000): SearchResult;

    public function healthy(): bool;

    /** Number of searchable products, null when the engine cannot tell. */
    public function documents(): ?int;
}
