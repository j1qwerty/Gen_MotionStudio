# A soft, repeating arpeggio with a changing bass
def score(cue, api):
    for i, root in enumerate([146.83, 110, 130.81, 98, 146.83, 110, 130.81, 98]):
        api.note(i*3, 2.9, root, .24)
        for j, ratio in enumerate([2, 3, 4, 4.5, 3, 4, 6, 4.5]):
            api.note(i*3+j*.375, .97, root*ratio, .09 if j%2 else .16)


