<?php
declare(strict_types=1);

namespace Gimt\Support\Search;

final class SearchResult
{
    /**
     * @param list<int> $ids best match first
     * @param string|null $didYouMean the corrected query that $ids belong to, when the typed one matched nothing
     * @param bool $partial $ids match only some of the words, because no product has them all
     */
    public function __construct(public readonly array $ids, public readonly ?string $didYouMean = null, public readonly bool $partial = false)
    {
    }

    /** Products were found for every word, as typed. */
    public function isExact(): bool
    {
        return $this->ids !== [] && $this->didYouMean === null && !$this->partial;
    }
}
