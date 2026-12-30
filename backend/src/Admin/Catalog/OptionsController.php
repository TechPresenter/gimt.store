<?php
declare(strict_types=1);

namespace Gimt\Admin\Catalog;

use Gimt\Core\Db;
use Gimt\Core\Request;
use Gimt\Core\Response;

/** Choices for the select boxes of admin forms. */
final class OptionsController
{
    public function show(Request $request): Response
    {
        return Response::json([
            'categories' => Db::all('SELECT c.id, c.name, c.parent_id FROM categories c LEFT JOIN categories p ON p.id = c.parent_id ORDER BY COALESCE(p.sort_order, c.sort_order), COALESCE(p.id, c.id), p.id IS NOT NULL, c.sort_order, c.name'),
            'brands' => Db::all('SELECT id, name, kind FROM brands ORDER BY name, id'),
            'authors' => Db::all('SELECT id, name FROM authors ORDER BY name, id'),
            'vendors' => Db::all("SELECT id, company, status FROM vendors WHERE status IN ('approved', 'inactive') ORDER BY company, id"),
            'terms' => Db::all('SELECT id, type, name FROM terms ORDER BY type, sort_order, name, id'),
        ]);
    }
}
