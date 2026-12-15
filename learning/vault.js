/* ============================================================================
   learning/vault.js  —  THE ONE FILE YOU EDIT to add a paper to the vault.
   Every theme's graph and every notes page reads from here.

   HOW TO ADD A PAPER
   ---------------------------------------------------------------------------
   1. Copy  learning/papers/_template.html  to  learning/papers/<slug>.html
      and set  <body data-note-id="<slug>">  in the copy. Write your notes.

   2. Add a node to `nodes` below:
        {
          id:      'my-paper',                 // must match data-note-id
          title:   'Full Paper Title',
          short:   'Short label',              // text under the bubble
          authors: 'First Author et al.',
          year:    2024,
          tags:    ['robotics', 'vla'],
          summary: 'One line on what the paper is about.',
          url:     'https://arxiv.org/abs/....',   // optional: the paper itself
          href:    'papers/my-paper.html',     // relative to learning/
          status:  'draft'                     // 'draft' = hollow bubble,
        }                                      // 'done'  = filled bubble

   3. Add links to `links` so it connects to the papers it relates to:
        { source: 'my-paper', target: 'attention', label: 'builds on' }
      Read it as "source LABEL target". The label is optional and shows on
      hover. Both ids must exist in `nodes`.

   That's it. No build step. Bubbles size themselves by how many links they
   have, and each notes page lists its linked papers automatically.

   ---------------------------------------------------------------------------
   !! SAMPLE DATA !!  The entries below are PLACEHOLDERS so the graph has
   something to show. Replace them with the papers you have actually worked
   through. Only "attention" has a (sample) written note; the rest are drafts.
   ========================================================================== */
window.VAULT = {
  nodes: [
    {
      id: 'attention',
      title: 'Attention Is All You Need',
      short: 'Transformer',
      authors: 'Vaswani, Shazeer, Parmar, Uszkoreit, Jones, Gomez, Kaiser, Polosukhin',
      year: 2017,
      tags: ['transformers', 'sequence models'],
      summary: 'Drops recurrence entirely and builds a sequence model out of attention alone.',
      url: 'https://arxiv.org/abs/1706.03762',
      href: 'papers/attention.html',
      status: 'done'
    },
    {
      id: 'resnet',
      title: 'Deep Residual Learning for Image Recognition',
      short: 'ResNet',
      authors: 'He, Zhang, Ren, Sun',
      year: 2015,
      tags: ['vision', 'cnn'],
      summary: 'Skip connections that let very deep networks actually train.',
      url: 'https://arxiv.org/abs/1512.03385',
      href: 'papers/resnet.html',
      status: 'draft'
    },
    {
      id: 'faster-rcnn',
      title: 'Faster R-CNN: Towards Real-Time Object Detection with Region Proposal Networks',
      short: 'Faster R-CNN',
      authors: 'Ren, He, Girshick, Sun',
      year: 2015,
      tags: ['vision', 'detection'],
      summary: 'A region proposal network that shares features with the detector. The model I used for supernova classification.',
      url: 'https://arxiv.org/abs/1506.01497',
      href: 'papers/faster-rcnn.html',
      status: 'draft'
    },
    {
      id: 'vit',
      title: 'An Image is Worth 16x16 Words: Transformers for Image Recognition at Scale',
      short: 'ViT',
      authors: 'Dosovitskiy et al.',
      year: 2020,
      tags: ['vision', 'transformers'],
      summary: 'Cut an image into patches and feed them to a plain transformer.',
      url: 'https://arxiv.org/abs/2010.11929',
      href: 'papers/vit.html',
      status: 'draft'
    },
    {
      id: 'clip',
      title: 'Learning Transferable Visual Models From Natural Language Supervision',
      short: 'CLIP',
      authors: 'Radford et al.',
      year: 2021,
      tags: ['vision', 'language', 'contrastive'],
      summary: 'Trains an image encoder and a text encoder to agree on 400M image-caption pairs.',
      url: 'https://arxiv.org/abs/2103.00020',
      href: 'papers/clip.html',
      status: 'draft'
    },
    {
      id: 'ddpm',
      title: 'Denoising Diffusion Probabilistic Models',
      short: 'DDPM',
      authors: 'Ho, Jain, Abbeel',
      year: 2020,
      tags: ['generative', 'diffusion'],
      summary: 'Generate samples by learning to undo noise one small step at a time.',
      url: 'https://arxiv.org/abs/2006.11239',
      href: 'papers/ddpm.html',
      status: 'done'
    },
    {
      id: 'flow-matching',
      title: 'Flow Matching for Generative Modeling',
      short: 'Flow Matching',
      authors: 'Lipman, Chen, Ben-Hamu, Nickel, Le',
      year: 2022,
      tags: ['generative', 'flow matching'],
      summary: 'Learn a velocity field that carries noise to data along straight lines, so sampling takes a few big steps.',
      url: 'https://arxiv.org/abs/2210.02747',
      href: 'papers/flow-matching.html',
      status: 'done'
    },
    {
      id: 'diffusion-policy',
      title: 'Diffusion Policy: Visuomotor Policy Learning via Action Diffusion',
      short: 'Diffusion Policy',
      authors: 'Chi, Feng, Du, Xu, Cousineau, Burchfiel, Song',
      year: 2023,
      tags: ['robotics', 'imitation learning', 'diffusion'],
      summary: 'Treats a robot policy as a diffusion model over short action sequences.',
      url: 'https://arxiv.org/abs/2303.04137',
      href: 'papers/diffusion-policy.html',
      status: 'draft'
    },
    {
      id: 'act',
      title: 'Learning Fine-Grained Bimanual Manipulation with Low-Cost Hardware',
      short: 'ACT / ALOHA',
      authors: 'Zhao, Kumar, Levine, Finn',
      year: 2023,
      tags: ['robotics', 'imitation learning'],
      summary: 'Action Chunking with Transformers, plus the low-cost ALOHA teleoperation rig.',
      url: 'https://arxiv.org/abs/2304.13705',
      href: 'papers/act.html',
      status: 'draft'
    },
    {
      id: 'rt-2',
      title: 'RT-2: Vision-Language-Action Models Transfer Web Knowledge to Robotic Control',
      short: 'RT-2',
      authors: 'Brohan et al.',
      year: 2023,
      tags: ['robotics', 'vla'],
      summary: 'Fine-tunes a vision-language model to output robot actions as text tokens.',
      url: 'https://arxiv.org/abs/2307.15818',
      href: 'papers/rt-2.html',
      status: 'draft'
    },
    {
      id: 'pi0',
      title: 'π0: A Vision-Language-Action Flow Model for General Robot Control',
      short: 'π0',
      authors: 'Black et al.',
      year: 2024,
      tags: ['robotics', 'vla', 'flow matching'],
      summary: 'A VLM backbone with a flow-matching action head, trained across many robots.',
      url: 'https://arxiv.org/abs/2410.24164',
      href: 'papers/pi0.html',
      status: 'draft'
    }
  ],

  // Read each one as: source LABEL target
  links: [
    { source: 'resnet',           target: 'faster-rcnn',      label: 'backbone for' },
    { source: 'vit',              target: 'attention',        label: 'transformer on patches' },
    { source: 'vit',              target: 'resnet',           label: 'alternative to' },
    { source: 'clip',             target: 'vit',              label: 'image encoder' },
    { source: 'clip',             target: 'attention',        label: 'text encoder' },
    { source: 'act',              target: 'attention',        label: 'transformer policy' },
    { source: 'act',              target: 'resnet',           label: 'vision backbone' },
    { source: 'diffusion-policy', target: 'ddpm',             label: 'builds on' },
    { source: 'diffusion-policy', target: 'act',              label: 'also predicts action chunks' },
    { source: 'rt-2',             target: 'vit',              label: 'vision encoder' },
    { source: 'rt-2',             target: 'attention',        label: 'actions as tokens' },
    { source: 'pi0',              target: 'rt-2',             label: 'builds on' },
    { source: 'pi0',              target: 'diffusion-policy', label: 'diffusion-style actions' },
    { source: 'pi0',              target: 'act',              label: 'action chunking' },
    { source: 'pi0',              target: 'clip',             label: 'CLIP-style encoder' },
    { source: 'flow-matching',    target: 'ddpm',             label: 'straighter, faster alternative to' },
    { source: 'pi0',              target: 'flow-matching',    label: 'action expert' }
  ]
};
