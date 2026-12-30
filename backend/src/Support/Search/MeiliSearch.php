<?php
declare(strict_types=1);

namespace Gimt\Support\Search;

use Gimt\Core\Config;
use Gimt\Core\Http;
use Gimt\Core\Logger;
use Gimt\Support\Isbn;
use RuntimeException;

/** Meilisearch over HTTP. When the server does not answer, the MySQL search takes over. */
final class MeiliSearch implements SearchDriver
{
    private const SETTINGS = [
        'searchableAttributes' => ['name', 'isbn', 'sku', 'authors', 'brand', 'subtitle', 'text'],
        'displayedAttributes' => ['id'],
        'rankingRules' => ['words', 'typo', 'proximity', 'attribute', 'sort', 'exactness', 'sold_count:desc'],
        'typoTolerance' => ['disableOnAttributes' => ['isbn', 'sku']],
        'pagination' => ['maxTotalHits' => 1000],
    ];

    public function name(): string
    {
        return 'meilisearch';
    }

    public function search(string $query, int $limit = 1000): SearchResult
    {
        try {
            $find = fn (string $words, int $limit): array => array_column($this->call('POST', '/search', [
                'q' => Isbn::to13($query) ?? $query,
                'limit' => $limit,
                'attributesToRetrieve' => ['id'],
                'matchingStrategy' => $words,
            ], 3)['hits'], 'id');
            // "last" drops words from the end until something matches; only "all" tells whether that was necessary.
            $ids = $find('last', $limit);
            return new SearchResult($ids, partial: $ids !== [] && $find('all', 1) === []);
        } catch (RuntimeException $e) {
            Logger::warning('Meilisearch failed, using MySQL', ['error' => $e->getMessage()]);
            return (new MysqlSearch())->search($query, $limit);
        }
    }

    public function healthy(): bool
    {
        return $this->documents() !== null;
    }

    public function documents(): ?int
    {
        try {
            return $this->call('GET', '/stats', null, 3)['numberOfDocuments'] ?? null;
        } catch (RuntimeException) {
            return null;
        }
    }

    /** Empties the index and applies the settings; upsert() fills it again. */
    public function reset(): void
    {
        $this->call('PATCH', '/settings', self::SETTINGS);
        $this->call('DELETE', '/documents');
    }

    /** @param list<array> $documents */
    public function upsert(array $documents): void
    {
        $this->call('POST', '/documents?primaryKey=id', $documents);
    }

    /** @param list<int> $ids */
    public function delete(array $ids): void
    {
        $this->call('POST', '/documents/delete-batch', $ids);
    }

    private function call(string $method, string $path, ?array $body = null, int $timeout = 30): array
    {
        $key = Config::str('meili.key');
        $response = Http::request(
            $method,
            Config::str('meili.host') . '/indexes/' . rawurlencode(Config::str('meili.index')) . $path,
            $body,
            $key === '' ? [] : ['Authorization' => "Bearer $key"],
            $timeout,
        );
        if ($response['status'] >= 300 || !is_array($response['json'])) {
            throw new RuntimeException("Meilisearch answered {$response['status']}: " . ($response['json']['message'] ?? 'unexpected response'));
        }
        return $response['json'];
    }
}
