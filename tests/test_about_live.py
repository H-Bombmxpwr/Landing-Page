import os
import sys
import unittest
from datetime import date
from unittest import mock

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

import about_live  # noqa: E402


def _item(title, year, rating=None, watched='2026-12-01', poster='https://a.ltrbxd.com/p.jpg',
          link='https://letterboxd.com/hbombmxpwr/film/x/'):
    rating_tag = f'<letterboxd:memberRating>{rating}</letterboxd:memberRating>' if rating is not None else ''
    return f'''<item><title>{title}, {year}</title><link>{link}</link>
      <letterboxd:watchedDate>{watched}</letterboxd:watchedDate>
      <letterboxd:filmTitle>{title}</letterboxd:filmTitle>
      <letterboxd:filmYear>{year}</letterboxd:filmYear>{rating_tag}
      <description><![CDATA[ <p><img src="{poster}"/></p> <p>review</p> ]]></description></item>'''


LIST_ITEM = '''<item><title>My favourite films</title><link>https://letterboxd.com/hbombmxpwr/list/fav/</link>
  <description><![CDATA[ <p>a list</p> ]]></description></item>'''


def _rss(*items):
    return ('<?xml version="1.0" encoding="utf-8"?><rss version="2.0" '
            'xmlns:letterboxd="https://letterboxd.com"><channel><title>x</title>'
            + ''.join(items) + '</channel></rss>')


class LetterboxdTests(unittest.TestCase):
    def test_letterboxd_parses_reviews(self):
        xml = _rss(_item('Birdman', 2014, rating=4.5, poster='https://a.ltrbxd.com/birdman.jpg'))
        reviews = about_live.parse_letterboxd_rss(xml)
        self.assertEqual(reviews, [{
            'title': 'Birdman', 'year': '2014', 'rating': 4.5,
            'poster': 'https://a.ltrbxd.com/birdman.jpg',
            'url': 'https://letterboxd.com/hbombmxpwr/film/x/', 'watched': '2026-12-01',
        }])

    def test_letterboxd_skips_list_items(self):
        xml = _rss(LIST_ITEM, _item('Heat', 1995, rating=5))
        reviews = about_live.parse_letterboxd_rss(xml)
        self.assertEqual([r['title'] for r in reviews], ['Heat'])

    def test_letterboxd_missing_rating_is_none(self):
        reviews = about_live.parse_letterboxd_rss(_rss(_item('Heat', 1995)))
        self.assertIsNone(reviews[0]['rating'])

    def test_letterboxd_respects_limit(self):
        xml = _rss(*[_item(f'Film {i}', 2000 + i, rating=3) for i in range(6)])
        self.assertEqual(len(about_live.parse_letterboxd_rss(xml, limit=4)), 4)

    def test_letterboxd_month_count(self):
        xml = _rss(_item('A', 2001, watched='2026-12-01'), _item('B', 2002, watched='2026-12-10'),
                   _item('C', 2003, watched='2026-11-30'), LIST_ITEM)
        self.assertEqual(about_live.count_logged_this_month(xml, date(2026, 12, 13)), 2)


class LichessTests(unittest.TestCase):
    def test_lichess_picks_most_played_speed(self):
        data = {'url': 'https://lichess.org/@/H-Bombmxpwr', 'perfs': {
            'bullet': {'games': 2336, 'rating': 1918},
            'blitz': {'games': 2036, 'rating': 1801},
            'rapid': {'games': 316, 'rating': 1898},
            'classical': {'games': 9000, 'rating': 1619, 'prov': True},
            'puzzle': {'games': 9999, 'rating': 2121},
        }, 'count': {'all': 5000}}
        self.assertEqual(about_live.parse_lichess_user(data), {
            'rating': 1918, 'speed': 'bullet', 'rapid': 1898, 'games': 5000,
            'url': 'https://lichess.org/@/H-Bombmxpwr',
        })

    def test_lichess_provisional_rapid_is_none(self):
        data = {'url': 'u', 'perfs': {'rapid': {'games': 3, 'rating': 1500, 'prov': True}}}
        self.assertIsNone(about_live.parse_lichess_user(data)['rapid'])

    def test_lichess_no_games_rating_none(self):
        data = {'url': 'https://lichess.org/@/x', 'perfs': {}, 'count': {'all': 0}}
        result = about_live.parse_lichess_user(data)
        self.assertIsNone(result['rating'])
        self.assertIsNone(result['speed'])


GAME = ('{"id":"JWH1kCF3","speed":"bullet","lastMoveAt":1796761150106,"status":"outoftime",'
        '"players":{"white":{"user":{"name":"oepa","id":"oepa"},"rating":1900},'
        '"black":{"user":{"name":"H-Bombmxpwr","id":"h-bombmxpwr"},"rating":1926}},"winner":"white"}')


class LichessGameTests(unittest.TestCase):
    def test_lichess_game_loss(self):
        self.assertEqual(about_live.parse_lichess_game(GAME, 'H-Bombmxpwr'), {
            'id': 'JWH1kCF3', 'result': 'loss', 'opponent': 'oepa', 'opponentRating': 1900, 'speed': 'bullet',
            'url': 'https://lichess.org/JWH1kCF3', 'date': '2026-12-08',
        })

    def test_lichess_game_draw_and_win(self):
        draw = GAME.replace(',"winner":"white"', '')
        self.assertEqual(about_live.parse_lichess_game(draw, 'H-Bombmxpwr')['result'], 'draw')
        win = GAME.replace('"winner":"white"', '"winner":"black"')
        self.assertEqual(about_live.parse_lichess_game(win, 'H-Bombmxpwr')['result'], 'win')

    def test_lichess_game_empty_is_none(self):
        self.assertIsNone(about_live.parse_lichess_game('', 'H-Bombmxpwr'))


class GithubTests(unittest.TestCase):
    def test_github_last_push(self):
        user = {'public_repos': 42, 'html_url': 'https://github.com/H-Bombmxpwr'}
        repos = [{'name': 'Landing-Page', 'pushed_at': '2026-12-13T20:00:00Z'}]
        self.assertEqual(about_live.parse_github_user(user, repos), {
            'publicRepos': 42, 'lastPush': '2026-12-13T20:00:00Z', 'lastRepo': 'Landing-Page',
            'url': 'https://github.com/H-Bombmxpwr',
        })

    def test_github_no_repos(self):
        result = about_live.parse_github_user({'public_repos': 0, 'html_url': 'u'}, [])
        self.assertIsNone(result['lastPush'])


def _calendar(counts, start='2026-12-01'):
    """GraphQL contributionCalendar payload for consecutive days from start."""
    from datetime import date as d, timedelta
    first = d.fromisoformat(start)
    levels = ['NONE', 'FIRST_QUARTILE', 'SECOND_QUARTILE', 'THIRD_QUARTILE', 'FOURTH_QUARTILE']
    days = [{'date': (first + timedelta(i)).isoformat(), 'contributionCount': c,
             'contributionLevel': levels[min(c, 4)]} for i, c in enumerate(counts)]
    weeks = [{'contributionDays': days[i:i + 7]} for i in range(0, len(days), 7)]
    return {'data': {'user': {'contributionsCollection': {'contributionCalendar': {
        'totalContributions': sum(counts), 'weeks': weeks}}}}}


class ContributionTests(unittest.TestCase):
    def test_contributions_grid_and_levels(self):
        result = about_live.parse_github_contributions(_calendar([0, 1, 2, 3, 9, 0, 0, 5]), date(2026, 12, 8))
        self.assertEqual(result['total'], 20)
        self.assertEqual(len(result['weeks']), 2)
        self.assertEqual([d['level'] for d in result['weeks'][0]], [0, 1, 2, 3, 4, 0, 0])
        self.assertEqual(result['weeks'][1][0], {'date': '2026-12-08', 'count': 5, 'level': 4})

    def test_contributions_streaks(self):
        # 3-day run, gap, 2-day run ending today
        result = about_live.parse_github_contributions(_calendar([1, 1, 1, 0, 1, 1]), date(2026, 12, 6))
        self.assertEqual(result['longestStreak'], 3)
        self.assertEqual(result['currentStreak'], 2)

    def test_contributions_streak_survives_quiet_today(self):
        # nothing yet today doesn't break a streak that ran through yesterday
        result = about_live.parse_github_contributions(_calendar([1, 1, 0]), date(2026, 12, 3))
        self.assertEqual(result['currentStreak'], 2)

    def test_contributions_ignores_future_days(self):
        result = about_live.parse_github_contributions(_calendar([1, 0, 0]), date(2026, 12, 1))
        self.assertEqual(result['currentStreak'], 1)

    def test_contributions_need_token(self):
        with mock.patch.dict(os.environ, {'GITHUB_TOKEN': ''}), \
             mock.patch.object(about_live, '_post_json') as post:
            self.assertIsNone(about_live.fetch_about_live()['contributions'])
        post.assert_not_called()

    def test_contributions_fetched_with_token(self):
        with mock.patch.dict(os.environ, {'GITHUB_TOKEN': 't'}), \
             mock.patch.object(about_live, '_get', side_effect=OSError('down')), \
             mock.patch.object(about_live, '_post_json', return_value=_calendar([2, 0])) as post:
            result = about_live.fetch_about_live()
        self.assertEqual(result['contributions']['total'], 2)
        self.assertEqual(post.call_args[0][0], 'https://api.github.com/graphql')
        self.assertEqual(post.call_args[0][1]['variables'], {'login': 'H-Bombmxpwr'})


class FetchTests(unittest.TestCase):
    def test_fetch_about_live_isolates_failures(self):
        def fake_get(url, accept='application/json'):
            if 'lichess' in url:
                raise OSError('down')
            if 'letterboxd' in url:
                return _rss(_item('Heat', 1995, rating=5))
            if url.endswith('/users/H-Bombmxpwr'):
                return '{"public_repos": 3, "html_url": "u"}'
            return '[]'
        with mock.patch.object(about_live, '_get', side_effect=fake_get), \
             mock.patch.object(about_live, '_post_json', side_effect=OSError('down')):
            result = about_live.fetch_about_live()
        self.assertIsNone(result['lichess'])
        self.assertEqual(result['letterboxd']['reviews'][0]['title'], 'Heat')
        self.assertEqual(result['github']['publicRepos'], 3)

    def test_lichess_last_game_is_last_rapid_game(self):
        urls = []

        def fake_get(url, accept='application/json'):
            urls.append(url)
            if '/api/games/user/' in url:
                return GAME.replace('"speed":"bullet"', '"speed":"rapid"')
            if '/api/user/' in url:
                return '{"url": "u", "perfs": {"rapid": {"games": 316, "rating": 1898}}}'
            raise OSError('not under test')
        with mock.patch.object(about_live, '_get', side_effect=fake_get):
            result = about_live.fetch_about_live()
        games_url = next(u for u in urls if '/api/games/user/' in u)
        self.assertIn('perfType=rapid', games_url)
        self.assertEqual(result['lichess']['lastGame']['speed'], 'rapid')
        self.assertEqual(result['lichess']['lastGame']['id'], 'JWH1kCF3')

    def test_fetch_about_live_all_down(self):
        with mock.patch.object(about_live, '_get', side_effect=OSError('down')), \
             mock.patch.object(about_live, '_post_json', side_effect=OSError('down')):
            result = about_live.fetch_about_live()
        self.assertEqual(result, {'lichess': None, 'letterboxd': None, 'github': None,
                                  'contributions': None})


if __name__ == '__main__':
    unittest.main()
