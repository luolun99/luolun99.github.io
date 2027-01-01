# European IT services: market size and growth

Separate from the rating tool in `../rating/`. Public data only.

- `european-it-services-model.xlsx`: the model. Yellow cells are judgements.
- `index.html`, `app.js`, `style.css`: the web page. It takes its numbers from `data.js`.
- `build_model.py`: creates the workbook. Inputs and source links are in this file.
- `export_data.py`: writes `data.js` from the workbook.

To update: change the inputs in `build_model.py`, run it, open and save the workbook in Excel or LibreOffice so it calculates, then run `export_data.py`. Running `build_model.py` overwrites changes made directly in the workbook.
