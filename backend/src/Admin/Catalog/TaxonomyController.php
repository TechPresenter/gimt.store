<?php
declare(strict_types=1);

namespace Gimt\Admin\Catalog;

use Gimt\Admin\Common\ContentChange;
use Gimt\Admin\Common\ListQuery;
use Gimt\Admin\Common\MediaPath;
use Gimt\Admin\Common\Write;
use Gimt\Core\ApiException;
use Gimt\Core\Db;
use Gimt\Core\Request;
use Gimt\Core\Response;
use Gimt\Support\Design\References;
use Gimt\Support\Slug;

/**
 * List, add, edit and delete for the flat things products are tagged with: brands, authors and terms.
 * Entries in use by products cannot be deleted, only hidden.
 */
abstract class TaxonomyController
{
    protected const TABLE = '';
    protected const LABEL = '';
    protected const RULES = [];
    /** Counts the products of one entry; t = this table. */
    protected const PRODUCTS = '';
    /** Field with an image path, if any. */
    protected const IMAGE = null;

    abstract protected function filtered(Request $request): ListQuery;

    abstract protected function shape(array $row): array;

    /** Storefront page of an entry, null when it has none. */
    abstract protected function path(array $row): ?string;

    /** Key used in collection rules, e.g. "brand" or "exam". */
    abstract protected function ruleKey(array $row): string;

    /** Columns that, together with the slug, must be unique. */
    protected function slugScope(array $input): array
    {
        return [];
    }

    public function index(Request $request): Response
    {
        return $this->filtered($request)->respond($this->columns(), static::TABLE . ' t', $this->shape(...));
    }

    public function store(Request $request): Response
    {
        $input = $this->input($request);
        $id = $this->save($request, null, "Added {$input['name']}", static fn (): int => Db::insert(static::TABLE, $input));
        $row = $this->row($id);
        ContentChange::published(...array_filter([$this->path($row)]));
        return Response::json($this->shape($row), status: 201);
    }

    public function update(Request $request, int $id): Response
    {
        $before = $this->row($id);
        $input = $this->input($request, $before);
        $this->save($request, $id, "Updated {$input['name']}", function () use ($id, $before, $input): void {
            if ($before['is_active'] && !$input['is_active']) {
                References::checkUnused($this->ruleKey($before), $before['slug'], static::LABEL);
            }
            Db::update(static::TABLE, $input, ['id' => $id]);
            SlugReferences::rename($this->ruleKey($before), $before['slug'], $input['slug']);
            $after = $input + $before;
            if ($this->path($before) !== null && $this->path($after) !== null) {
                ContentChange::moved($this->path($before), $this->path($after));
            }
        });
        $after = $this->row($id);
        $paths = array_filter([$this->path($before), $this->path($after)]);
        $before['name'] === $after['name'] ? ContentChange::published(...$paths) : ContentChange::products($this->productIds($id), ...$paths);
        return Response::json($this->shape($after));
    }

    public function destroy(Request $request, int $id): Response
    {
        $row = $this->row($id);
        $this->save($request, $id, "Deleted {$row['name']}", function () use ($id, $row): void {
            $used = count($this->productIds($id));
            if ($used > 0) {
                $products = $used === 1 ? '1 product uses' : "$used products use";
                throw ApiException::conflict("$products this " . static::LABEL . '. Change those products first, or hide it instead of deleting it.');
            }
            References::checkUnused($this->ruleKey($row), $row['slug'], static::LABEL);
            Db::delete(static::TABLE, ['id' => $id]);
        }, 'delete');
        ContentChange::published(...array_filter([$this->path($row)]));
        return Response::json(['ok' => true]);
    }

    /** @return list<int> products tagged with this entry, archived ones included */
    abstract protected function productIds(int $id): array;

    private function columns(): string
    {
        return 't.*, (' . static::PRODUCTS . ') AS product_count';
    }

    private function row(int $id): array
    {
        return Db::one('SELECT ' . $this->columns() . ' FROM ' . static::TABLE . ' t WHERE t.id = ?', [$id])
            ?? throw ApiException::notFound('This ' . static::LABEL . ' no longer exists.');
    }

    private function input(Request $request, ?array $before = null): array
    {
        $input = $request->fill($before ?? [])->validate(static::RULES);
        if (static::IMAGE !== null) {
            MediaPath::check([static::IMAGE => $input[static::IMAGE]]);
        }
        $scope = $this->slugScope($input);
        foreach (array_keys($scope) as $column) {
            if ($before !== null && $before[$column] !== $input[$column]) {
                throw ApiException::validation([$column => 'This cannot be changed later. Add a new entry instead.']);
            }
        }
        $input['slug'] ??= Slug::unique(static::TABLE, $input['name'], $before['id'] ?? null, $scope);
        return $input;
    }

    private function save(Request $request, ?int $id, string $summary, callable $change, ?string $verb = null): mixed
    {
        $action = static::LABEL . '.' . ($verb ?? ($id === null ? 'create' : 'update'));
        return Write::unique(
            ['uq_' . static::TABLE => ['slug', 'Another ' . static::LABEL . ' already uses this address.']],
            static fn (): mixed => Write::run($request, $action, $id, $summary, $change),
        );
    }
}
