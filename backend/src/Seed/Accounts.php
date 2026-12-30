<?php
declare(strict_types=1);

namespace Gimt\Seed;

use Gimt\Core\Config;
use Gimt\Core\Db;
use Gimt\Support\Auth;
use RuntimeException;

/**
 * Staff accounts and demo customers. Passwords come from backend/.env and are created there when missing;
 * they are never shown. Only the demo customer and the staff can sign in.
 */
final class Accounts
{
    /** The customer the client signs in with. */
    public const DEMO_EMAIL = 'demo@example.com';

    /** No password matches this hash. */
    private const NO_PASSWORD = '!';

    public static function run(): string
    {
        $dice = new Dice(41);
        $people = Data::load('content/people');
        $staffHash = Auth::hash(self::password('SEED_ADMIN_PASSWORD'));
        $joined = date('Y-m-d H:i:s', strtotime('today -400 days 10:00'));
        foreach ($people['staff'] as [$name, $email, $role]) {
            Db::insert('users', [
                'name' => $name,
                'email' => $email,
                'password_hash' => $staffHash,
                'role' => $role,
                'email_verified_at' => $joined,
                'is_demo' => $role !== 'super_admin', // demo:clear must never remove the owner
                'created_at' => $joined,
            ]);
        }

        $demoHash = Auth::hash(self::password('SEED_CUSTOMER_PASSWORD'));
        foreach ([$people['demo'], ...$people['customers']] as $index => [$name, $line1, $line2, $city, $state, $pincode, $avatar]) {
            $isDemo = $index === 0;
            $created = date('Y-m-d H:i:s', strtotime('today -' . ($isDemo ? 75 : $dice->int(1, 40) + ($index % 3 === 0 ? 5 : 62)) . ' days') + $dice->int(8 * 60, 21 * 60) * 60);
            $phone = sprintf('90000%05d', $index + 1);
            $userId = Db::insert('users', [
                'name' => $name,
                'email' => $isDemo ? self::DEMO_EMAIL : strtolower(str_replace(' ', '.', $name)) . '@example.com',
                'phone' => $phone,
                'password_hash' => $isDemo ? $demoHash : self::NO_PASSWORD,
                'avatar' => self::avatar($avatar),
                'email_verified_at' => $isDemo || $dice->chance(80) ? $created : null,
                'marketing_opt_in' => $dice->chance(45),
                'is_demo' => true,
                'created_at' => $created,
                'updated_at' => $created,
            ]);
            $address = ['user_id' => $userId, 'name' => $name, 'phone' => $phone, 'line1' => $line1, 'line2' => $line2, 'city' => $city, 'state' => $state, 'pincode' => $pincode, 'created_at' => $created];
            Db::insert('addresses', $address + ['label' => 'Home', 'is_default' => true]);
            if ($isDemo) {
                Db::insert('addresses', ['line1' => 'Sunrise Public School (Demo), Library', 'line2' => 'Sector 27', 'label' => 'School', 'is_default' => false] + $address);
            }
        }
        return count($people['staff']) . ' staff, ' . (1 + count($people['customers'])) . ' customers';
    }

    private static function avatar(?int $number): ?string
    {
        $path = sprintf('avatars/person-%02d.webp', $number ?? 0);
        return $number !== null && is_file(Config::media($path)) ? $path : null;
    }

    /** Reads a password from the environment or backend/.env; a missing one is made up and written there. */
    private static function password(string $key): string
    {
        $file = Config::root('.env');
        $known = getenv($key);
        if ($known === false && preg_match("/^$key=(.+)$/m", (string) @file_get_contents($file), $match)) {
            $known = trim($match[1], " \t\r\"'");
        }
        if ($known !== false && $known !== '') {
            return $known;
        }
        $password = rtrim(strtr(base64_encode(random_bytes(15)), '+/', '-_'), '=');
        $text = (string) @file_get_contents($file);
        $text = preg_match("/^$key=.*$/m", $text) ? preg_replace("/^$key=.*$/m", "$key=$password", $text) : rtrim($text) . "\n\n# Sign-in of the seeded " . ($key === 'SEED_ADMIN_PASSWORD' ? 'staff accounts' : 'demo customer') . "\n$key=$password\n";
        if (file_put_contents($file, $text) === false) {
            throw new RuntimeException("Add $key to backend/.env first: the file is not writable.");
        }
        echo "  A password was created as $key in backend/.env\n";
        return $password;
    }
}
