<?php
declare(strict_types=1);

/**
 * What the visitor statistics know about the world outside: Gimt\Analytics\Arrival, Agent and Places.
 * The rules that use these lists are described in docs/BACKEND.md under "Visitor statistics".
 */
return [
    // Website a visitor comes from => [name, Channel in analytics.ts]. Also stands for its subdomains, unless they have a line
    // of their own. "google.*" is the address without anything in front, in every country. Apps of Android send their package name.
    'websites' => [
        'google.*' => ['Google', 'search'],
        'images.google.com' => ['Google', 'search'],
        'lens.google.com' => ['Google', 'search'],
        'news.google.com' => ['Google News', 'search'],
        'com.google.android.googlequicksearchbox' => ['Google', 'search'],
        'bing.com' => ['Bing', 'search'],
        'duckduckgo.com' => ['DuckDuckGo', 'search'],
        'search.yahoo.com' => ['Yahoo', 'search'],
        'yahoo.*' => ['Yahoo', 'search'],
        'search.brave.com' => ['Brave Search', 'search'],
        'ecosia.org' => ['Ecosia', 'search'],
        'qwant.com' => ['Qwant', 'search'],
        'startpage.com' => ['Startpage', 'search'],
        'yandex.*' => ['Yandex', 'search'],
        'ya.ru' => ['Yandex', 'search'],
        'baidu.com' => ['Baidu', 'search'],
        'search.naver.com' => ['Naver', 'search'],
        'petalsearch.com' => ['Petal Search', 'search'],
        'kagi.com' => ['Kagi', 'search'],

        'chatgpt.com' => ['ChatGPT', 'ai'],
        'chat.openai.com' => ['ChatGPT', 'ai'],
        'com.openai.chatgpt' => ['ChatGPT', 'ai'],
        'perplexity.ai' => ['Perplexity', 'ai'],
        'ai.perplexity.app.android' => ['Perplexity', 'ai'],
        'gemini.google.com' => ['Gemini', 'ai'],
        'com.google.android.apps.bard' => ['Gemini', 'ai'],
        'copilot.microsoft.com' => ['Copilot', 'ai'],
        'copilot.com' => ['Copilot', 'ai'],
        'claude.ai' => ['Claude', 'ai'],
        'deepseek.com' => ['DeepSeek', 'ai'],
        'grok.com' => ['Grok', 'ai'],
        'meta.ai' => ['Meta AI', 'ai'],
        'chat.mistral.ai' => ['Mistral', 'ai'],
        'you.com' => ['You.com', 'ai'],

        'facebook.com' => ['Facebook', 'social'],
        'fb.com' => ['Facebook', 'social'],
        'fb.me' => ['Facebook', 'social'],
        'com.facebook.katana' => ['Facebook', 'social'],
        'com.facebook.lite' => ['Facebook', 'social'],
        'instagram.com' => ['Instagram', 'social'],
        'com.instagram.android' => ['Instagram', 'social'],
        'threads.net' => ['Threads', 'social'],
        'threads.com' => ['Threads', 'social'],
        'youtube.com' => ['YouTube', 'social'],
        'youtu.be' => ['YouTube', 'social'],
        'com.google.android.youtube' => ['YouTube', 'social'],
        'linkedin.com' => ['LinkedIn', 'social'],
        'lnkd.in' => ['LinkedIn', 'social'],
        'com.linkedin.android' => ['LinkedIn', 'social'],
        'x.com' => ['X', 'social'],
        'twitter.com' => ['X', 'social'],
        't.co' => ['X', 'social'],
        'com.twitter.android' => ['X', 'social'],
        'pinterest.*' => ['Pinterest', 'social'],
        'pinterest.com' => ['Pinterest', 'social'],
        'pin.it' => ['Pinterest', 'social'],
        'reddit.com' => ['Reddit', 'social'],
        'com.reddit.frontpage' => ['Reddit', 'social'],
        'quora.com' => ['Quora', 'social'],
        'snapchat.com' => ['Snapchat', 'social'],
        'sharechat.com' => ['ShareChat', 'social'],
        'tumblr.com' => ['Tumblr', 'social'],
        'tiktok.com' => ['TikTok', 'social'],
        'vk.com' => ['VK', 'social'],

        'whatsapp.com' => ['WhatsApp', 'messaging'],
        'wa.me' => ['WhatsApp', 'messaging'],
        'l.wl.co' => ['WhatsApp', 'messaging'],
        'com.whatsapp' => ['WhatsApp', 'messaging'],
        'com.whatsapp.w4b' => ['WhatsApp', 'messaging'],
        't.me' => ['Telegram', 'messaging'],
        'telegram.org' => ['Telegram', 'messaging'],
        'telegram.me' => ['Telegram', 'messaging'],
        'org.telegram.messenger' => ['Telegram', 'messaging'],
        'messenger.com' => ['Messenger', 'messaging'],
        'm.me' => ['Messenger', 'messaging'],
        'arattai.in' => ['Arattai', 'messaging'],
        'discord.com' => ['Discord', 'messaging'],
        'slack.com' => ['Slack', 'messaging'],
        'teams.microsoft.com' => ['Microsoft Teams', 'messaging'],

        'mail.google.com' => ['Gmail', 'email'],
        'com.google.android.gm' => ['Gmail', 'email'],
        'mail.yahoo.com' => ['Yahoo Mail', 'email'],
        'outlook.com' => ['Outlook', 'email'],
        'outlook.live.com' => ['Outlook', 'email'],
        'outlook.office.com' => ['Outlook', 'email'],
        'outlook.office365.com' => ['Outlook', 'email'],
        'com.microsoft.office.outlook' => ['Outlook', 'email'],
        'mail.zoho.com' => ['Zoho Mail', 'email'],
        'mail.zoho.in' => ['Zoho Mail', 'email'],
        'mail.rediff.com' => ['Rediffmail', 'email'],
        'mail.proton.me' => ['Proton Mail', 'email'],
    ],

    // Stations on the way through the shop itself, such as the payment page: nobody discovers the shop there.
    'stations' => ['cashfree.com', 'accounts.google.com'],

    // What people and programs write into utm_source, besides the websites above => [name, Channel].
    'sources' => [
        'google' => ['Google', 'search'],
        'gmb' => ['Google', 'search'],
        'gbp' => ['Google', 'search'],
        'google_business' => ['Google', 'search'],
        'googleads' => ['Google', 'ads'],
        'google_ads' => ['Google', 'ads'],
        'google-ads' => ['Google', 'ads'],
        'adwords' => ['Google', 'ads'],
        'bing' => ['Bing', 'search'],
        'yahoo' => ['Yahoo', 'search'],
        'duckduckgo' => ['DuckDuckGo', 'search'],
        'chatgpt' => ['ChatGPT', 'ai'],
        'openai' => ['ChatGPT', 'ai'],
        'perplexity' => ['Perplexity', 'ai'],
        'gemini' => ['Gemini', 'ai'],
        'copilot' => ['Copilot', 'ai'],
        'claude' => ['Claude', 'ai'],
        'facebook' => ['Facebook', 'social'],
        'fb' => ['Facebook', 'social'],
        'instagram' => ['Instagram', 'social'],
        'ig' => ['Instagram', 'social'],
        'insta' => ['Instagram', 'social'],
        'youtube' => ['YouTube', 'social'],
        'yt' => ['YouTube', 'social'],
        'linkedin' => ['LinkedIn', 'social'],
        'twitter' => ['X', 'social'],
        'x' => ['X', 'social'],
        'threads' => ['Threads', 'social'],
        'pinterest' => ['Pinterest', 'social'],
        'reddit' => ['Reddit', 'social'],
        'quora' => ['Quora', 'social'],
        'snapchat' => ['Snapchat', 'social'],
        'sharechat' => ['ShareChat', 'social'],
        'whatsapp' => ['WhatsApp', 'messaging'],
        'wa' => ['WhatsApp', 'messaging'],
        'telegram' => ['Telegram', 'messaging'],
        'tg' => ['Telegram', 'messaging'],
        'arattai' => ['Arattai', 'messaging'],
        'sms' => ['SMS', 'messaging'],
        'newsletter' => ['Newsletter', 'email'], // the mails of the e-mail studio
        'email' => ['E-mail', 'email'],
        'e-mail' => ['E-mail', 'email'],
        'mail' => ['E-mail', 'email'],
    ],

    // utm_medium => Channel. "ads" and "email" win over the source, the others only help when the source is not known.
    'mediums' => array_fill_keys(['cpc', 'ppc', 'cpm', 'cpv', 'paid', 'ad', 'ads', 'display', 'banner', 'paidsearch', 'paid_search', 'paid-search', 'paidsocial', 'paid_social', 'paid-social', 'remarketing', 'retargeting', 'shopping'], 'ads')
        + array_fill_keys(['email', 'e-mail', 'mail', 'newsletter'], 'email')
        + array_fill_keys(['social', 'social_media', 'social-media', 'organic_social'], 'social')
        + array_fill_keys(['sms', 'whatsapp', 'telegram', 'messenger', 'push', 'chat'], 'messaging')
        + ['organic' => 'search', 'referral' => 'referral'],

    // Marks of a paid click. fbclid is on every link that leaves Facebook, paid or not.
    'paid_clicks' => ['gclid' => 'Google', 'gbraid' => 'Google', 'wbraid' => 'Google', 'msclkid' => 'Bing'],

    // In the browser of these apps a visit without a sender comes from the app itself => Channel.
    'apps' => ['Instagram' => 'social', 'Facebook' => 'social', 'WhatsApp' => 'messaging'],

    // Parts of the user agent of programs that pretend to be a browser: search engines, link previews, checks of
    // availability, tests of speed. CUBOT is a maker of telephones.
    'robots' => '(?<!cu)bot(?:\b|_)|crawl|spider|slurp|scrap|archiver|httrack|headless|phantomjs|puppeteer|playwright|selenium|lighthouse|page ?speed|ptst|gtmetrix|powershell'
        . '|preview|externalhit|facebookcatalog|meta-external|embedly|vkshare|skypeuri|imgproxy|flipboard|feedfetcher|google-|googleother|mediapartners|yandex(?!search)|baidu(?!browser|boxapp)|bytespider'
        . '|chatgpt-user|perplexity-user|claude-user|ahrefs|semrush|screaming frog|uptime|pingdom|statuscake|site24x7|newrelic|datadog|checkly|hetrix|monitoring|zabbix|nagios',

    // Names of time zones from before, which browsers still send => country. PHP knows the countries of the present names only.
    'old_timezones' => [
        'Asia/Calcutta' => 'IN', 'Asia/Katmandu' => 'NP', 'Asia/Dacca' => 'BD', 'Asia/Rangoon' => 'MM', 'Asia/Saigon' => 'VN', 'Asia/Thimbu' => 'BT', 'Asia/Ulan_Bator' => 'MN', 'Asia/Chongqing' => 'CN',
        'Asia/Chungking' => 'CN', 'Asia/Harbin' => 'CN', 'Asia/Kashgar' => 'CN', 'Asia/Macao' => 'MO', 'Asia/Ujung_Pandang' => 'ID', 'Asia/Ashkhabad' => 'TM', 'Asia/Tel_Aviv' => 'IL', 'Asia/Istanbul' => 'TR',
        'Europe/Kiev' => 'UA', 'Europe/Uzhgorod' => 'UA', 'Europe/Zaporozhye' => 'UA', 'Europe/Nicosia' => 'CY', 'Europe/Belfast' => 'GB', 'Atlantic/Faeroe' => 'FO', 'Atlantic/Jan_Mayen' => 'SJ',
        'Africa/Asmera' => 'ER', 'Africa/Timbuktu' => 'ML', 'America/Buenos_Aires' => 'AR', 'America/Catamarca' => 'AR', 'America/Cordoba' => 'AR', 'America/Jujuy' => 'AR', 'America/Mendoza' => 'AR',
        'America/Rosario' => 'AR', 'America/Godthab' => 'GL', 'America/Indianapolis' => 'US', 'America/Fort_Wayne' => 'US', 'America/Knox_IN' => 'US', 'America/Louisville' => 'US', 'America/Shiprock' => 'US',
        'America/Atka' => 'US', 'America/Montreal' => 'CA', 'America/Thunder_Bay' => 'CA', 'America/Nipigon' => 'CA', 'America/Coral_Harbour' => 'CA', 'America/Virgin' => 'VI', 'America/Porto_Acre' => 'BR',
        'America/Ensenada' => 'MX', 'America/Santa_Isabel' => 'MX', 'US/Eastern' => 'US', 'US/Central' => 'US', 'US/Mountain' => 'US', 'US/Pacific' => 'US', 'US/Alaska' => 'US', 'US/Hawaii' => 'US',
        'Canada/Eastern' => 'CA', 'Canada/Central' => 'CA', 'Canada/Mountain' => 'CA', 'Canada/Pacific' => 'CA', 'Canada/Atlantic' => 'CA', 'Australia/ACT' => 'AU', 'Australia/NSW' => 'AU', 'Australia/North' => 'AU',
        'Australia/South' => 'AU', 'Australia/West' => 'AU', 'Australia/Queensland' => 'AU', 'Australia/Victoria' => 'AU', 'Australia/Tasmania' => 'AU', 'Australia/Canberra' => 'AU', 'Australia/Currie' => 'AU',
        'Pacific/Samoa' => 'AS', 'Pacific/Truk' => 'FM', 'Pacific/Yap' => 'FM', 'Pacific/Ponape' => 'FM', 'Pacific/Enderbury' => 'KI', 'Pacific/Johnston' => 'UM',
        'GB' => 'GB', 'Singapore' => 'SG', 'Hongkong' => 'HK', 'Japan' => 'JP', 'Israel' => 'IL', 'Turkey' => 'TR', 'Iran' => 'IR', 'Egypt' => 'EG', 'NZ' => 'NZ', 'PRC' => 'CN', 'ROC' => 'TW', 'ROK' => 'KR',
    ],

    // ISO 639 => name in English.
    'languages' => [
        'en' => 'English', 'hi' => 'Hindi', 'bn' => 'Bengali', 'ta' => 'Tamil', 'te' => 'Telugu', 'mr' => 'Marathi', 'gu' => 'Gujarati', 'kn' => 'Kannada', 'ml' => 'Malayalam', 'pa' => 'Punjabi', 'or' => 'Odia', 'as' => 'Assamese',
        'ur' => 'Urdu', 'sa' => 'Sanskrit', 'ne' => 'Nepali', 'mai' => 'Maithili', 'bho' => 'Bhojpuri', 'kok' => 'Konkani', 'sd' => 'Sindhi', 'ks' => 'Kashmiri', 'mni' => 'Manipuri', 'si' => 'Sinhala', 'my' => 'Burmese', 'dz' => 'Dzongkha',
        'ar' => 'Arabic', 'fa' => 'Persian', 'ps' => 'Pashto', 'he' => 'Hebrew', 'tr' => 'Turkish', 'zh' => 'Chinese', 'ja' => 'Japanese', 'ko' => 'Korean', 'th' => 'Thai', 'vi' => 'Vietnamese', 'id' => 'Indonesian', 'ms' => 'Malay', 'fil' => 'Filipino',
        'fr' => 'French', 'de' => 'German', 'es' => 'Spanish', 'pt' => 'Portuguese', 'it' => 'Italian', 'nl' => 'Dutch', 'ru' => 'Russian', 'uk' => 'Ukrainian', 'pl' => 'Polish', 'cs' => 'Czech', 'sk' => 'Slovak', 'hu' => 'Hungarian', 'ro' => 'Romanian',
        'bg' => 'Bulgarian', 'el' => 'Greek', 'sr' => 'Serbian', 'hr' => 'Croatian', 'sl' => 'Slovenian', 'sv' => 'Swedish', 'da' => 'Danish', 'nb' => 'Norwegian', 'no' => 'Norwegian', 'fi' => 'Finnish', 'et' => 'Estonian', 'lv' => 'Latvian', 'lt' => 'Lithuanian',
        'sw' => 'Swahili', 'am' => 'Amharic', 'af' => 'Afrikaans', 'ka' => 'Georgian', 'hy' => 'Armenian', 'az' => 'Azerbaijani', 'kk' => 'Kazakh', 'uz' => 'Uzbek', 'km' => 'Khmer', 'lo' => 'Lao', 'mn' => 'Mongolian',
    ],

    // ISO 3166 => name in English.
    'countries' => [
        'AD' => 'Andorra', 'AE' => 'United Arab Emirates', 'AF' => 'Afghanistan', 'AG' => 'Antigua and Barbuda', 'AI' => 'Anguilla', 'AL' => 'Albania', 'AM' => 'Armenia', 'AO' => 'Angola', 'AQ' => 'Antarctica', 'AR' => 'Argentina',
        'AS' => 'American Samoa', 'AT' => 'Austria', 'AU' => 'Australia', 'AW' => 'Aruba', 'AX' => 'Åland Islands', 'AZ' => 'Azerbaijan', 'BA' => 'Bosnia and Herzegovina', 'BB' => 'Barbados', 'BD' => 'Bangladesh', 'BE' => 'Belgium',
        'BF' => 'Burkina Faso', 'BG' => 'Bulgaria', 'BH' => 'Bahrain', 'BI' => 'Burundi', 'BJ' => 'Benin', 'BL' => 'Saint Barthélemy', 'BM' => 'Bermuda', 'BN' => 'Brunei', 'BO' => 'Bolivia', 'BQ' => 'Caribbean Netherlands',
        'BR' => 'Brazil', 'BS' => 'Bahamas', 'BT' => 'Bhutan', 'BV' => 'Bouvet Island', 'BW' => 'Botswana', 'BY' => 'Belarus', 'BZ' => 'Belize', 'CA' => 'Canada', 'CC' => 'Cocos Islands', 'CD' => 'DR Congo',
        'CF' => 'Central African Republic', 'CG' => 'Congo', 'CH' => 'Switzerland', 'CI' => 'Ivory Coast', 'CK' => 'Cook Islands', 'CL' => 'Chile', 'CM' => 'Cameroon', 'CN' => 'China', 'CO' => 'Colombia', 'CR' => 'Costa Rica',
        'CU' => 'Cuba', 'CV' => 'Cape Verde', 'CW' => 'Curaçao', 'CX' => 'Christmas Island', 'CY' => 'Cyprus', 'CZ' => 'Czechia', 'DE' => 'Germany', 'DJ' => 'Djibouti', 'DK' => 'Denmark', 'DM' => 'Dominica',
        'DO' => 'Dominican Republic', 'DZ' => 'Algeria', 'EC' => 'Ecuador', 'EE' => 'Estonia', 'EG' => 'Egypt', 'EH' => 'Western Sahara', 'ER' => 'Eritrea', 'ES' => 'Spain', 'ET' => 'Ethiopia', 'FI' => 'Finland',
        'FJ' => 'Fiji', 'FK' => 'Falkland Islands', 'FM' => 'Micronesia', 'FO' => 'Faroe Islands', 'FR' => 'France', 'GA' => 'Gabon', 'GB' => 'United Kingdom', 'GD' => 'Grenada', 'GE' => 'Georgia', 'GF' => 'French Guiana',
        'GG' => 'Guernsey', 'GH' => 'Ghana', 'GI' => 'Gibraltar', 'GL' => 'Greenland', 'GM' => 'Gambia', 'GN' => 'Guinea', 'GP' => 'Guadeloupe', 'GQ' => 'Equatorial Guinea', 'GR' => 'Greece', 'GS' => 'South Georgia',
        'GT' => 'Guatemala', 'GU' => 'Guam', 'GW' => 'Guinea-Bissau', 'GY' => 'Guyana', 'HK' => 'Hong Kong', 'HM' => 'Heard and McDonald Islands', 'HN' => 'Honduras', 'HR' => 'Croatia', 'HT' => 'Haiti', 'HU' => 'Hungary',
        'ID' => 'Indonesia', 'IE' => 'Ireland', 'IL' => 'Israel', 'IM' => 'Isle of Man', 'IN' => 'India', 'IO' => 'British Indian Ocean Territory', 'IQ' => 'Iraq', 'IR' => 'Iran', 'IS' => 'Iceland', 'IT' => 'Italy',
        'JE' => 'Jersey', 'JM' => 'Jamaica', 'JO' => 'Jordan', 'JP' => 'Japan', 'KE' => 'Kenya', 'KG' => 'Kyrgyzstan', 'KH' => 'Cambodia', 'KI' => 'Kiribati', 'KM' => 'Comoros', 'KN' => 'Saint Kitts and Nevis',
        'KP' => 'North Korea', 'KR' => 'South Korea', 'KW' => 'Kuwait', 'KY' => 'Cayman Islands', 'KZ' => 'Kazakhstan', 'LA' => 'Laos', 'LB' => 'Lebanon', 'LC' => 'Saint Lucia', 'LI' => 'Liechtenstein', 'LK' => 'Sri Lanka',
        'LR' => 'Liberia', 'LS' => 'Lesotho', 'LT' => 'Lithuania', 'LU' => 'Luxembourg', 'LV' => 'Latvia', 'LY' => 'Libya', 'MA' => 'Morocco', 'MC' => 'Monaco', 'MD' => 'Moldova', 'ME' => 'Montenegro',
        'MF' => 'Saint Martin', 'MG' => 'Madagascar', 'MH' => 'Marshall Islands', 'MK' => 'North Macedonia', 'ML' => 'Mali', 'MM' => 'Myanmar', 'MN' => 'Mongolia', 'MO' => 'Macao', 'MP' => 'Northern Mariana Islands', 'MQ' => 'Martinique',
        'MR' => 'Mauritania', 'MS' => 'Montserrat', 'MT' => 'Malta', 'MU' => 'Mauritius', 'MV' => 'Maldives', 'MW' => 'Malawi', 'MX' => 'Mexico', 'MY' => 'Malaysia', 'MZ' => 'Mozambique', 'NA' => 'Namibia',
        'NC' => 'New Caledonia', 'NE' => 'Niger', 'NF' => 'Norfolk Island', 'NG' => 'Nigeria', 'NI' => 'Nicaragua', 'NL' => 'Netherlands', 'NO' => 'Norway', 'NP' => 'Nepal', 'NR' => 'Nauru', 'NU' => 'Niue',
        'NZ' => 'New Zealand', 'OM' => 'Oman', 'PA' => 'Panama', 'PE' => 'Peru', 'PF' => 'French Polynesia', 'PG' => 'Papua New Guinea', 'PH' => 'Philippines', 'PK' => 'Pakistan', 'PL' => 'Poland', 'PM' => 'Saint Pierre and Miquelon',
        'PN' => 'Pitcairn', 'PR' => 'Puerto Rico', 'PS' => 'Palestine', 'PT' => 'Portugal', 'PW' => 'Palau', 'PY' => 'Paraguay', 'QA' => 'Qatar', 'RE' => 'Réunion', 'RO' => 'Romania', 'RS' => 'Serbia',
        'RU' => 'Russia', 'RW' => 'Rwanda', 'SA' => 'Saudi Arabia', 'SB' => 'Solomon Islands', 'SC' => 'Seychelles', 'SD' => 'Sudan', 'SE' => 'Sweden', 'SG' => 'Singapore', 'SH' => 'Saint Helena', 'SI' => 'Slovenia',
        'SJ' => 'Svalbard and Jan Mayen', 'SK' => 'Slovakia', 'SL' => 'Sierra Leone', 'SM' => 'San Marino', 'SN' => 'Senegal', 'SO' => 'Somalia', 'SR' => 'Suriname', 'SS' => 'South Sudan', 'ST' => 'São Tomé and Príncipe', 'SV' => 'El Salvador',
        'SX' => 'Sint Maarten', 'SY' => 'Syria', 'SZ' => 'Eswatini', 'TC' => 'Turks and Caicos Islands', 'TD' => 'Chad', 'TF' => 'French Southern Territories', 'TG' => 'Togo', 'TH' => 'Thailand', 'TJ' => 'Tajikistan', 'TK' => 'Tokelau',
        'TL' => 'Timor-Leste', 'TM' => 'Turkmenistan', 'TN' => 'Tunisia', 'TO' => 'Tonga', 'TR' => 'Türkiye', 'TT' => 'Trinidad and Tobago', 'TV' => 'Tuvalu', 'TW' => 'Taiwan', 'TZ' => 'Tanzania', 'UA' => 'Ukraine',
        'UG' => 'Uganda', 'UM' => 'US Outlying Islands', 'US' => 'United States', 'UY' => 'Uruguay', 'UZ' => 'Uzbekistan', 'VA' => 'Vatican City', 'VC' => 'Saint Vincent and the Grenadines', 'VE' => 'Venezuela', 'VG' => 'British Virgin Islands', 'VI' => 'US Virgin Islands',
        'VN' => 'Vietnam', 'VU' => 'Vanuatu', 'WF' => 'Wallis and Futuna', 'WS' => 'Samoa', 'XK' => 'Kosovo', 'YE' => 'Yemen', 'YT' => 'Mayotte', 'ZA' => 'South Africa', 'ZM' => 'Zambia', 'ZW' => 'Zimbabwe',
    ],
];
