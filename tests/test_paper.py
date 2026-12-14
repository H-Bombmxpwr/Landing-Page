import unittest

import app as site


class PaperReaderTests(unittest.TestCase):
    def setUp(self):
        self.client = site.app.test_client()

    def test_paper_project_renders_every_page(self):
        resp = self.client.get('/projects/space-cryptography')
        self.assertEqual(resp.status_code, 200)
        html = resp.get_data(as_text=True)
        self.assertIn('data-paper-reader', html)
        self.assertIn('pages/page-01.webp', html)
        self.assertIn('pages/page-24.webp', html)

    def test_paper_is_not_downloadable(self):
        html = self.client.get('/projects/space-cryptography').get_data(as_text=True)
        self.assertNotIn('.pdf', html)
        self.assertNotIn('fa-download', html)

    def test_page_images_stay_out_of_gallery(self):
        project = site.get_project_by_id('space-cryptography')
        self.assertFalse(any('/pages/' in path for path in project.get('galleryImages', [])))

    def test_projects_without_pages_have_no_reader(self):
        html = self.client.get('/projects/fpv-drone').get_data(as_text=True)
        self.assertNotIn('data-paper-reader', html)


if __name__ == '__main__':
    unittest.main()
