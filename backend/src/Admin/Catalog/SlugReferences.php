<?php
declare(strict_types=1);

namespace Gimt\Admin\Catalog;

use Gimt\Core\Db;
use Gimt\Support\Design\References;
use Gimt\Support\Format;

/** Collection rules and the design of the shop name categories, brands, terms and collections by slug. */
final class SlugReferences
{
    /**
     * Keeps rules, product sections and links working after a slug changed. Call it in the same transaction.
     *
     * @param string $name rule key: category, brand, author, exam, class, collection…
     */
    public static function rename(string $name, string $old, string $new): void
    {
        if ($old === $new) {
            return;
        }
        foreach (Db::pairs('SELECT id, rules FROM collections WHERE rules IS NOT NULL') as $id => $json) {
            $rules = Format::json($json);
            $slugs = array_map('trim', explode(',', (string) ($rules[$name] ?? '')));
            if (in_array($old, $slugs, true)) {
                $rules[$name] = implode(',', array_map(static fn (string $slug): string => $slug === $old ? $new : $slug, $slugs));
                Db::update('collections', ['rules' => $rules], ['id' => $id]);
            }
        }
        References::rename($name, $old, $new);
    }
}
