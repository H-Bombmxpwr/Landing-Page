import os
import sys
import unittest
from unittest import mock

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)
os.chdir(ROOT)  # app.py opens static/data/*.json by relative path

import about_live  # noqa: E402
import app as site  # noqa: E402

DEGREES = [
    {'date': '2024-05', 'kind': 'degree', 'title': 'B.S. Electrical Engineering',
     'org': 'University of Illinois Urbana-Champaign'},
    {'date': '2026-05', 'kind': 'degree', 'title': 'M.S. Electrical & Computer Engineering',
     'org': 'Johns Hopkins University'},
]


class TimelineTests(unittest.TestCase):
    def test_timeline_mixes_degrees_and_projects(self):
        projects = {'personal': [{'id': 'p1', 'title': 'Thing', 'date': '2025-03'}], 'academic': []}
        with site.app.test_request_context():
            years = site.build_about_timeline(projects, DEGREES)
        self.assertEqual([y for y, _ in years], ['2026', '2025', '2024'])
        self.assertEqual(years[0][1][0]['org'], 'Johns Hopkins University')
        self.assertEqual(years[1][1][0]['kind'], 'project')
        self.assertEqual(years[1][1][0]['url'], '/projects/p1')

    def test_timeline_skips_undated_project(self):
        projects = {'personal': [{'id': 'p1', 'title': 'No date'}], 'academic': []}
        with site.app.test_request_context():
            years = site.build_about_timeline(projects, [])
        self.assertEqual(years, [])


class AboutLiveRouteTests(unittest.TestCase):
    def setUp(self):
        site._about_live_cache.update(at=0.0, data=None)
        self.client = site.app.test_client()

    def test_about_live_all_down_returns_200_nulls(self):
        with mock.patch.object(about_live, '_get', side_effect=OSError('down')), \
             mock.patch.object(about_live, '_post_json', side_effect=OSError('down')):
            resp = self.client.get('/api/about-live')
        self.assertEqual(resp.status_code, 200)
        self.assertEqual(resp.get_json(), {'lichess': None, 'letterboxd': None, 'github': None,
                                           'contributions': None})

    def test_about_live_all_down_not_cached(self):
        with mock.patch.object(about_live, '_get', side_effect=OSError('down')), \
             mock.patch.object(about_live, '_post_json', side_effect=OSError('down')):
            self.client.get('/api/about-live')
        self.assertIsNone(site._about_live_cache['data'])

    def test_about_page_renders(self):
        resp = self.client.get('/about')
        self.assertEqual(resp.status_code, 200)
        html = resp.get_data(as_text=True)
        self.assertIn('whoami', html)
        self.assertIn('Johns Hopkins University', html)
        self.assertIn('data-about-live', html)



class TerminalTimelineTests(unittest.TestCase):
    def test_terminal_projects_carry_dates(self):
        with mock.patch.object(site, 'load_projects', return_value={
            'personal': [{'id': 'a', 'title': 'A', 'date': '2025-03'}], 'academic': []}):
            data = site.get_terminal_projects()
        self.assertEqual(data['personal'][0]['date'], '2025-03')

    def test_pages_expose_milestones_to_terminal(self):
        html = site.app.test_client().get('/').get_data(as_text=True)
        self.assertIn('window.TERMINAL_MILESTONES', html)
        self.assertIn('Johns Hopkins University', html)

if __name__ == '__main__':
    unittest.main()
